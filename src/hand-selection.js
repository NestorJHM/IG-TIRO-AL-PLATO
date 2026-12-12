import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { HAND_SELECTION as C } from "./config.js";
import { getViewBounds } from "./view-layout.js";
import { RETRO_FONT } from "./retro-text.js";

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
  for (const choice of C.choices) {
    const canvas = document.createElement("canvas");
    canvas.width = C.textureWidth;
    canvas.height = C.textureHeight;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = C.background;
    ctx.fillRect(0, 0, C.textureWidth, C.textureHeight);
    ctx.textAlign = "center";
    ctx.fillStyle = C.labelColor;
    ctx.font = `${C.labelSize}px ${RETRO_FONT}`;
    ctx.fillText(choice.label, C.textureWidth / 2, C.labelY, C.textureWidth - C.padding * 2);
    ctx.fillStyle = C.textColor;
    ctx.font = `${C.textSize}px ${RETRO_FONT}`;
    ctx.fillText(
      `Culata: mano ${choice.stock}`,
      C.textureWidth / 2,
      C.stockY,
      C.textureWidth - C.padding * 2,
    );
    ctx.fillText(
      `Apoyo: ${choice.front}`,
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
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(canvas),
        color: C.normalTint,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        fog: false,
      }),
    );
    card.material.map.minFilter = card.material.map.magFilter = THREE.NearestFilter;
    card.material.map.generateMipmaps = false;
    card.name = `hand-choice-${choice.hand}`;
    card.userData.handedness = choice.hand;
    card.renderOrder = C.renderOrder;
    group.add(card);
    cards.push(card);
    hints.push({ ctx, texture: card.material.map });
  }
  function layout(viewCamera) {
    const bounds = getViewBounds(viewCamera, -C.position.z);
    const width = bounds.width * C.viewportWidth;
    const height = bounds.height * C.viewportHeight;
    group.position.x = (bounds.left + bounds.right) / 2;
    group.position.y = (bounds.bottom + bounds.top) / 2;
    const portrait = bounds.width < bounds.height;
    const gap = (portrait ? bounds.height : bounds.width) * C.gapFraction;
    cards.forEach((card, index) => {
      if (portrait) {
        card.scale.set(width, (height - gap) / 2, 1);
        card.position.set(0, ((0.5 - index) * (height + gap)) / 2, 0);
      } else {
        card.scale.set((width - gap) / 2, height, 1);
        card.position.set(((index - 0.5) * (width + gap)) / 2, 0, 0);
      }
    });
  }
  layout(camera);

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
    layout,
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
        ctx.font = `${C.textSize}px ${RETRO_FONT}`;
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
