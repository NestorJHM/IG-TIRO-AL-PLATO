// Ejecutar con node tests/vr-flow.integration.js. Necesita Internet para Three.js.
// Prueba el main real con WebXR y DOM simulados; no necesita un visor ni WebGL.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, readdir, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

class Element {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.listeners = new Map();
    this.hidden = false;
    this.value = "";
    this.textContent = "";
    this.style = {};
    this.disabled = false;
  }
  appendChild(child) {
    this.children.push(child);
    child.parentElement = this;
    return child;
  }
  addEventListener(type, fn) {
    const list = this.listeners.get(type) || [];
    list.push(fn);
    this.listeners.set(type, list);
  }
  emit(type, extra = {}) {
    const event = { type, target: this, preventDefault() {}, ...extra };
    for (const fn of this.listeners.get(type) || []) fn(event);
  }
  getContext() {
    return (this.context ||= {
      operations: [],
      clearRect() {
        this.operations.push(["clearRect"]);
      },
      fillRect() {
        this.operations.push(["fillRect"]);
      },
      fillText(text) {
        this.operations.push(["fillText", text, this.font]);
      },
      drawImage(source) {
        this.operations.push(["drawImage", source]);
      },
      createRadialGradient() {
        return { addColorStop() {} };
      },
    });
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 1280, height: 720 };
  }
}
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const elements = new Map();
for (const match of html.matchAll(/<([a-z][\w-]*)([^>]*\bid="([^"]+)"[^>]*)>/gi)) {
  const element = new Element(match[1]);
  element.hidden = /\s+hidden(?:\s|$)/.test(match[2]);
  elements.set(match[3], element);
}
const doc = new Element("document");
doc.getElementById = (id) => {
  assert.ok(elements.has(id), `Elemento ${id} existente`);
  return elements.get(id);
};
doc.createElement = (tag) => new Element(tag);
doc.body = new Element("body");
const classes = new Set();
doc.body.classList = {
  add: (name) => classes.add(name),
  remove: (name) => classes.delete(name),
};
globalThis.document = doc;
globalThis.window = {
  innerWidth: 1280,
  innerHeight: 720,
  devicePixelRatio: 1,
  addEventListener() {},
};
globalThis.__vrFlow = {};
const url = "https://unpkg.com/three@0.126.0/build/three.module.js";
const response = await fetch(url);
assert.ok(response.ok);
const dir = await mkdtemp(join(tmpdir(), "clay-vr-flow-"));
const files = [];
const save = async (name, source) => {
  await writeFile(join(dir, name), source);
  files.push(name);
};
try {
  await save("package.json", JSON.stringify({ type: "module" }));
  await save("three-real.js", await response.text());
  await save(
    "three.js",
    `
    import * as THREE from './three-real.js';
    export * from './three-real.js';
    export class WebGLRenderer {
      constructor() {
        this.domElement=document.createElement('canvas');this.renderCalls=0;
        this.xr=new THREE.EventDispatcher();this.xr.isPresenting=false;
        this.controllers=[new THREE.Group(),new THREE.Group()];
        this.grips=[new THREE.Group(),new THREE.Group()];
        this.xr.getController=i=>this.controllers[i];this.xr.getControllerGrip=i=>this.grips[i];
        this.xr.viewerPose=null;
        this.xr.getCamera=camera=>{
          if(this.xr.viewerPose){
            camera.position.copy(this.xr.viewerPose.position);
            camera.quaternion.copy(this.xr.viewerPose.quaternion);
          }
          if(camera.parent)camera.parent.updateMatrixWorld(true);
          else camera.updateMatrixWorld(true);
          return camera;
        };
        this.xr.setReferenceSpaceType=()=>{};globalThis.__vrFlow.renderer=this;
      }
      setPixelRatio(){} setSize(){}
      setAnimationLoop(loop){this.loop=loop;}
      render(scene,camera){this.renderCalls++;this.scene=scene;this.camera=camera;scene.updateMatrixWorld(true);}
    }
  `,
  );
  await save(
    "vr-button.js",
    `export const VRButton={createButton(){const button=document.createElement('button');button.textContent='ENTER VR';return button;}};`,
  );
  await save(
    "game-spy.js",
    `
    import {ClayGame as RealGame} from './game.js';
    export class ClayGame extends RealGame {
      constructor(...args){super(...args);globalThis.__vrFlow.game=this;}
    }
  `,
  );
  await save(
    "session-spy.js",
    `
    import {VRSessionGate as RealSession} from './vr-session.js';
    export class VRSessionGate extends RealSession {
      constructor(...args) { super(...args); globalThis.__vrFlow.session = this; }
    }
  `,
  );
  for (const name of (await readdir(new URL("../src/", import.meta.url))).filter((name) =>
    name.endsWith(".js"),
  )) {
    let source = (await readFile(new URL(`../src/${name}`, import.meta.url), "utf8"))
      .replaceAll(url, pathToFileURL(join(dir, "three.js")).href)
      .replace("https://unpkg.com/three@0.126.0/examples/jsm/webxr/VRButton.js", "./vr-button.js");
    if (name === "app.js")
      source = source
        .replace('from "./game.js"', 'from "./game-spy.js"')
        .replace('from "./vr-session.js"', 'from "./session-spy.js"');
    await save(name, source);
  }
  await import(pathToFileURL(join(dir, "main.js")).href);
  const { renderer, game, session } = globalThis.__vrFlow;
  const { CONTROLS, EMULATED_VIEW, HUD, KEYBOARD_VR, PLAYER, RETICLE, SHOTGUN } = await import(
    pathToFileURL(join(dir, "config.js")).href
  );
  const THREE = await import(pathToFileURL(join(dir, "three-real.js")).href);
  const el = (id) => elements.get(id);
  let timestamp = 0;
  const frame = (seconds) => {
    timestamp += seconds * 1000;
    renderer.loop(timestamp);
  };
  const key = (code) => doc.emit("keydown", { code, target: doc.body });
  const release = (code) => doc.emit("keyup", { code, target: doc.body });
  const hand = (i, type) => renderer.controllers[i].dispatchEvent({ type });
  const enter = () => {
    renderer.xr.isPresenting = true;
    renderer.xr.dispatchEvent({ type: "sessionstart" });
    frame(0);
  };
  const exit = () => {
    renderer.xr.isPresenting = false;
    renderer.xr.dispatchEvent({ type: "sessionend" });
  };
  const grab = () => {
    hand(1, "squeezestart");
    hand(0, "squeezestart");
    frame(0.016);
  };

  assert.equal(el("welcome").hidden, false);
  assert.equal(renderer.domElement.hidden, false);
  assert.equal(elements.has("player-input"), false, "La bienvenida no pide nombre");
  assert.equal(el("vr-entry").children.length, 1);
  assert.equal(el("level-select").value, "beginner");
  el("level-select").value = "pro";
  el("level-select").emit("change");
  assert.equal(game.level.id, "pro", "El selector de inicio configura la partida");
  frame(30);
  key(CONTROLS.start);
  key(CONTROLS.reload);
  renderer.domElement.emit("pointerdown", {
    button: 0,
    isPrimary: true,
    clientX: 640,
    clientY: 360,
  });
  frame(30);
  assert.ok(renderer.renderCalls > 0, "La bienvenida dibuja el escenario sin iniciar el juego");
  const birds = renderer.scene.getObjectByName("welcome-birds");
  assert.equal(birds.visible, true);
  assert.equal(birds.children.length, 7);
  const birdPosition = birds.children[0].position.clone();
  frame(1);
  assert.notDeepEqual(birds.children[0].position.toArray(), birdPosition.toArray());
  assert.equal(game.phase, "ready");
  assert.equal(game.launchedTandas, 0);
  assert.equal(game.shots, 0);

  enter();
  assert.equal(el("welcome").hidden, true);
  assert.equal(renderer.domElement.hidden, false);
  assert.equal(game.phase, "ready", "Entrar da tiempo a sujetar los mandos");
  assert.equal(birds.visible, false, "Los pájaros desaparecen durante la sesión VR");
  assert.equal(session.introVisible, true);
  assert.equal(session.handSelectionVisible, false, "La guía precede a la elección de mano");
  assert.equal(renderer.scene.getObjectByName("vr-instructions").visible, true);
  const introCountdown = game.countdown;
  frame(5);
  assert.equal(game.countdown, introCountdown);
  key("Enter");
  frame(0);
  assert.equal(session.introVisible, false);
  assert.equal(session.handSelectionVisible, true, "Entrar en VR muestra la selección sin gatillo");
  assert.equal(renderer.scene.getObjectByName("handedness-menu").visible, true);
  const hud = renderer.scene.getObjectByName("player-status");
  assert.equal(
    hud.material.map.image.context.operations.some((op) => op[0] === "fillRect"),
    false,
    "Los cartuchos dejan ver el paisaje, sin dibujar un fondo",
  );
  assert.equal(hud.material.map.magFilter, THREE.NearestFilter);
  const hudCorner = hud
    .localToWorld(new THREE.Vector3(-HUD.worldWidth / 2, HUD.worldHeight / 2, 0))
    .project(renderer.camera);
  assert.ok(
    Math.abs(hudCorner.x + 1 - 2 * HUD.marginX) < 1e-8 && Math.abs(hudCorner.y - 1 + 2 * HUD.marginY) < 1e-8,
    "El cuadro de cartuchos queda dentro del margen superior izquierdo",
  );
  const score = renderer.scene.getObjectByName("player-score");
  const scoreCorner = score
    .localToWorld(new THREE.Vector3(HUD.scoreWorldWidth / 2, HUD.scoreWorldHeight / 2, 0))
    .project(renderer.camera);
  assert.ok(
    Math.abs(scoreCorner.x - 1 + 2 * HUD.marginX) < 1e-8 && Math.abs(scoreCorner.y - 1 + 2 * HUD.marginY) < 1e-8,
    "La puntuación queda dentro del margen superior derecho",
  );
  assert.equal(score.material.transparent, true);
  assert.equal(score.visible, false, "La elección de mano oculta la puntuación");
  const checkHUDScale = () => {
    const ammoPixel = (hud.scale.x * HUD.worldWidth) / HUD.width;
    const scorePixel = (score.scale.x * HUD.scoreWorldWidth) / HUD.scoreWidth;
    assert.ok(
      Math.abs(ammoPixel - scorePixel) < 1e-8,
      "Cartuchos y puntuación tienen la misma escala en pantalla",
    );
    const textFont = (panel, text) =>
      panel.material.map.image.context.operations.find(
        (op) => op[0] === "fillText" && op[1] === text,
      )[2];
    assert.equal(
      textFont(hud, "2 / 2"),
      textFont(score, "00000"),
      "Los números se dibujan con el mismo tamaño de letra",
    );
  };
  checkHUDScale();

  const { ClayGame } = await import(pathToFileURL(join(dir, "game.js")).href);
  const { createVRPanels } = await import(pathToFileURL(join(dir, "vr-panels.js")).href);
  const signalGame = new ClayGame();
  const signalCamera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 200);
  const guideImage = el("vr-grip-guide");
  guideImage.complete = true;
  guideImage.naturalWidth = 1672;
  guideImage.naturalHeight = 941;
  const signalPanels = createVRPanels(signalCamera);
  const signal = signalCamera.getObjectByName("plate-callout");
  const signalSession = { handedness: "right", helpVisible: false, handSelectionVisible: false };
  const signalContext = {
    inVR: true,
    rig: { valid: true, canFire: true },
    pair: {},
    viewCamera: signalCamera,
  };
  signalPanels.update(signalGame, { ...signalSession, helpVisible: true, introVisible: true }, signalContext);
  assert.ok(signalCamera.getObjectByName("vr-instructions").material.map.image.context.operations
    .some((op) => op[0] === "drawImage" && op[1] === guideImage),
    "La guía se dibuja aunque el PNG ya estuviera en caché antes de crear los paneles");
  signalGame.advance();
  for (let step = 0; step < 12; step++) {
    signalPanels.update(signalGame, signalSession, signalContext);
    assert.equal(signal.visible, true, `Aviso fijo a los ${step / 8} segundos`);
    const launched = signalGame.tick(0.125);
    assert.equal(launched, step === 11 ? 2 : 0, "Los platos esperan a completar 1,5 segundos");
  }
  signalPanels.update(signalGame, signalSession, signalContext);
  assert.equal(signal.visible, false);
  signalGame.ammo = 0;
  signalGame.resolvePlate(false);
  signalGame.resolvePlate(false);
  const reloadSignal = signalCamera.getObjectByName("next-tanda-reminder");
  for (let step = 0; step < 12; step++) {
    signalPanels.update(signalGame, signalSession, signalContext);
    assert.equal(reloadSignal.visible, step % 4 < 2, "¡RECARGA! parpadea cada 0,25 segundos");
    assert.ok(Math.abs(reloadSignal.position.x) < 1e-8);
    assert.ok(Math.abs(reloadSignal.position.y) < 1e-8, "Aviso en mitad de pantalla");
    signalGame.tick(0.125);
  }
  assert.deepEqual(
    [...new Set(reloadSignal.material.map.image.context.operations
      .filter((op) => op[0] === "fillText").map((op) => op[1]))],
    ["¡RECARGA!"],
  );
  signalPanels.update(signalGame, signalSession, signalContext);
  assert.equal(reloadSignal.visible, false, "¡RECARGA! desaparece al cumplir 1,5 segundos");
  signalGame.reset();
  signalGame.advance();
  signalGame.tick(signalGame.options.countdownSeconds);
  signalGame.resolvePlate(false);
  signalGame.resolvePlate(false);
  signalPanels.update(signalGame, signalSession, signalContext);
  assert.equal(signalGame.waitingForReloadPrompt, false, "Sin gastar cartuchos no se pide recarga");
  assert.equal(reloadSignal.visible, false);
  for (const [i, handedness] of [
    [0, "left"],
    [1, "right"],
  ]) {
    renderer.controllers[i].dispatchEvent({
      type: "connected",
      data: { targetRayMode: "tracked-pointer", handedness },
    });
  }
  renderer.grips[1].position.set(0.2, 1.3, -0.25);
  renderer.grips[0].position.set(0.2, 1.3, -0.65);
  assert.equal(game.phase, "ready", "No empieza sin agarrar la escopeta");
  assert.equal(
    session.handSelectionVisible,
    true,
    "La elección de mano ya está abierta antes de la primera tanda",
  );
  assert.equal(game.launchedTandas, 0);
  key(CONTROLS.start);
  frame(0);
  assert.equal(game.launchedTandas, 0, "S no salta la elección");
  const checkChoiceSize = () => {
    renderer.scene.updateMatrixWorld(true);
    const corners = ["left", "right"].flatMap((side) => {
      const card = renderer.scene.getObjectByName(`hand-choice-${side}`);
      return [-0.5, 0.5].flatMap((x) =>
        [-0.5, 0.5].map((y) =>
          card.localToWorld(new THREE.Vector3(x, y, 0)).project(renderer.camera),
        ),
      );
    });
    for (const axis of ["x", "y"]) {
      const span =
        Math.max(...corners.map((p) => p[axis])) - Math.min(...corners.map((p) => p[axis]));
      assert.ok(Math.abs(span - 1) < 1e-8, `Ambos cuadros ocupan el 50 % del eje ${axis}`);
    }
  };
  checkChoiceSize();
  renderer.camera.aspect = 390 / 844;
  renderer.camera.updateProjectionMatrix();
  frame(0);
  checkChoiceSize();
  checkHUDScale();
  renderer.camera.aspect = 1280 / 720;
  renderer.camera.updateProjectionMatrix();
  frame(0);

  const choose = (side) => {
    frame(0);
    const card = renderer.scene.getObjectByName(`hand-choice-${side}`);
    assert.equal(card.parent.visible, true);
    renderer.controllers[1].position.copy(renderer.grips[1].position);
    const destination = card.getWorldPosition(new THREE.Vector3());
    const origin = renderer.controllers[1].getWorldPosition(new THREE.Vector3());
    renderer.controllers[1].quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, -1),
      destination.sub(origin).normalize(),
    );
    hand(1, "selectstart");
  };
  choose("right");
  assert.equal(session.handedness, "right");
  assert.equal(game.phase, "ready");
  assert.equal(game.ammo, SHOTGUN.capacity);
  grab();
  hand(1, "selectstart");
  assert.equal(game.phase, "countdown");
  assert.equal(game.launchedTandas, 1);
  assert.equal(el("level-select").disabled, true);
  assert.equal(game.selectLevel("beginner"), false);
  assert.equal(game.ammo, SHOTGUN.capacity);
  const callout = renderer.scene.getObjectByName("plate-callout");
  frame(0);
  assert.equal(callout.visible, true, "El aviso aparece al empezar la ronda");
  assert.equal(
    renderer.scene.children.some((object) => object.userData.kind === "plate"),
    false,
    "Todavía no hay platos mientras se muestra el aviso",
  );
  assert.ok(callout.material.map.image.context.operations.some((op) => op[1] === "¡PLATO!"));
  for (const name of [
    "player-status",
    "player-score",
    "plate-callout",
    "hand-choice-left",
    "hand-choice-right",
  ]) {
    const panel = renderer.scene.getObjectByName(name);
    const texts = panel.material.map.image.context.operations.filter((op) => op[0] === "fillText");
    assert.ok(texts.length > 0);
    assert.ok(
      texts.every((op) => op[2].includes('"Arcade"')),
      `${name} usa la fuente pixelada`,
    );
  }
  frame(0.5);
  const beforeHelp = game.countdown;
  key(CONTROLS.help);
  frame(10);
  assert.equal(game.countdown, beforeHelp, "TAB pausa la simulación dentro del visor");
  assert.equal(renderer.scene.getObjectByName("vr-instructions").visible, true);
  assert.equal(callout.visible, false, "La ayuda oculta el aviso y pausa la espera");
  key(CONTROLS.help);
  frame(0);
  frame(0.25);
  assert.equal(renderer.scene.getObjectByName("vr-instructions").visible, false);
  const pausedCountdown = game.countdown;
  exit();
  frame(100);
  key(CONTROLS.start);
  key(CONTROLS.reload);
  frame(100);
  assert.equal(game.countdown, pausedCountdown, "Salir del visor congela la cuenta atrás");
  assert.equal(el("welcome").hidden, false);
  assert.equal(renderer.domElement.hidden, false);
  assert.equal("helpVisible" in game, false, "La pausa pertenece solo a la sesión");
  enter();
  assert.equal(game.countdown, pausedCountdown, "Volver no reinicia ni salta tiempo");
  frame(pausedCountdown + 0.01);
  assert.equal(game.phase, "playing");
  assert.equal(callout.visible, false, "El aviso desaparece cuando salen los platos");
  assert.equal(game.remaining, game.roundSize);
  const proPlate = renderer.scene.children.find((object) => object.userData.kind === "plate");
  assert.ok(
    Math.abs(proPlate.scale.x - game.level.plateDiameter / 0.5) < 1e-8,
    "El nivel Pro llega al plato que se lanza",
  );
  grab();
  hand(1, "selectstart");
  assert.equal(game.ammo, SHOTGUN.capacity - 1);
  const shots = game.shots;
  exit();
  key(CONTROLS.reload);
  key(CONTROLS.start);
  renderer.domElement.emit("pointerdown", { button: 0, isPrimary: true });
  frame(100);
  assert.equal(game.shots, shots);
  assert.equal(game.reloadRemaining, 0, "R se ignora en la bienvenida");
  enter();
  key(CONTROLS.reload);
  assert.equal(game.reloadRemaining, SHOTGUN.reloadSeconds);
  exit();
  frame(100);
  assert.equal(
    game.reloadRemaining,
    SHOTGUN.reloadSeconds,
    "La recarga queda en pausa fuera de VR",
  );
  enter();
  frame(SHOTGUN.reloadSeconds);
  assert.equal(game.ammo, SHOTGUN.capacity);
  const plate = renderer.scene.children.find((object) => object.userData.kind === "plate");
  const position = plate?.position.clone();
  const draws = renderer.renderCalls;
  exit();
  frame(100);
  assert.ok(renderer.renderCalls > draws, "Fuera de VR se dibuja la bienvenida");
  if (plate)
    assert.deepEqual(plate.position.toArray(), position.toArray(), "Los platos tampoco avanzan");
  enter();
  grab();
  game.ammo = 0;
  frame(10);
  assert.equal(game.phase, "between");
  frame(0);
  const reminder = renderer.scene.getObjectByName("next-tanda-reminder");
  assert.equal(reminder.visible, true);
  hand(1, "selectstart");
  assert.equal(game.launchedTandas, 1, "El gatillo no acorta el aviso de recarga");
  key(CONTROLS.reload);
  frame(SHOTGUN.reloadSeconds);
  assert.equal(game.phase, "between", "Una recarga rápida respeta los 1,5 segundos del aviso");
  assert.equal(reminder.visible, true);
  frame(0.3);
  assert.equal(game.launchedTandas, 2, "La recarga inicia la siguiente tanda sin gatillo");
  assert.equal(game.ammo, SHOTGUN.capacity, "El inicio automático no consume cartuchos");
  frame(0);
  assert.equal(callout.visible, true, "El aviso vuelve a aparecer antes de la siguiente tanda");
  assert.equal(reminder.visible, false);
  game.ammo = 0;
  frame(10);
  game.openAction();
  frame(SHOTGUN.reloadSeconds);
  frame(0.3);
  assert.equal(game.phase, "between", "El gesto debe terminar cerrando la escopeta");
  assert.equal(game.reloadReady, true);
  game.closeAction();
  frame(0);
  assert.equal(game.launchedTandas, 3, "Cerrar tras recargar inicia la tanda sin gatillo");
  assert.equal(callout.visible, true);
  for (let step = 0; step < 24 && game.phase !== "finished"; step++) frame(10);
  assert.equal(game.launchedTandas, 10, "Cada partida completa exactamente diez tandas");
  frame(10);
  assert.equal(game.phase, "finished");
  assert.equal(game.launchedTandas, 10, "No se inicia una undécima tanda automáticamente");
  assert.equal(reminder.visible, true, "El aviso final permanece hasta pulsar el gatillo");
  assert.ok(reminder.material.map.image.context.operations.some((op) => op[1] === "PARA NUEVA TANDA"));
  frame(30);
  assert.equal(reminder.visible, true);
  hand(1, "squeezeend");
  game.openAction();
  hand(0, "selectstart");
  assert.equal(session.pendingStart, true, "El gatillo de cualquiera de los mandos solicita otra partida");
  frame(0.016);
  assert.equal(game.phase, "finished", "Espera a que la escopeta esté cerrada y sujeta");
  assert.ok(reminder.material.map.image.context.operations.some((op) => op[1] === "CIERRA Y SUJETA"));
  game.closeAction();
  grab();
  assert.equal(session.introVisible, false, "La guía solo aparece al principio");
  assert.equal(session.handSelectionVisible, false, "La siguiente partida conserva el lado");
  frame(0.016);
  assert.equal(session.handedness, "right");
  assert.equal(game.launchedTandas, 1);
  assert.equal(game.phase, "countdown");
  assert.equal(renderer.scene.getObjectByName("handedness-menu").visible, false);
  exit();
  enter();
  assert.equal(
    renderer.scene.getObjectByName("player-shotgun").visible,
    false,
    "Al volver al visor se requieren los agarres",
  );
  grab();
  assert.equal(renderer.scene.getObjectByName("player-shotgun").visible, true);
  const reticle = renderer.scene.getObjectByName("shotgun-reticle");
  assert.ok(reticle.children.length > 2, "Aro con contorno, punto y cruz central");
  assert.ok(
    reticle.children.every(
      (o) => !o.material.depthTest && !o.material.depthWrite && !o.material.fog,
    ),
    "La mira no se oculta en el paisaje",
  );
  assert.ok(reticle.children.some((o) => o.material.color.getHex() === RETICLE.shadowColor));

  // El teclado sustituye a ambos mandos sin depender de sus eventos o posiciones.
  const k = KEYBOARD_VR.keys;
  key(k.toggle);
  frame(0.016);
  assert.equal(renderer.scene.getObjectByName("player-shotgun").visible, true);
  while (game.phase === "countdown") frame(0.02);
  assert.equal(game.phase, "playing");
  const simPlate = renderer.scene.children.find((object) => object.userData.kind === "plate");
  const simGun = renderer.scene.getObjectByName("player-shotgun");
  const simMuzzle = simGun
    .getObjectByName("shotgun")
    .children.find((o) => o.isGroup)
    .children.find((o) => o.type === "Object3D");
  const simAim = new THREE.Vector3(0, 0, -1).applyQuaternion(
    simMuzzle.getWorldQuaternion(new THREE.Quaternion()),
  );
  simPlate.position
    .copy(simMuzzle.getWorldPosition(new THREE.Vector3()))
    .addScaledVector(simAim, 25);
  simPlate.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), simAim.clone().negate());
  const simHits = game.hits;
  key(k.trigger);
  assert.equal(game.hits, simHits + 1, "Espacio dispara por el mismo cañón y acierta");
  const neutral = simGun.quaternion.clone();
  key(k.right);
  for (let i = 0; i < 20; i++) frame(0.02);
  release(k.right);
  assert.ok(simGun.quaternion.angleTo(neutral) > 0.15, "Las flechas orientan los dos mandos");
  key(k.stockGrip);
  frame(0.02);
  assert.equal(simGun.visible, false, "G suelta la culata");
  const heldAmmo = game.ammo;
  key(k.trigger);
  assert.equal(game.ammo, heldAmmo);
  key(k.reset);
  frame(0.02);
  assert.equal(simGun.visible, true, "C centra y vuelve a sujetar ambos agarres");
  key(k.supportGrip);
  frame(0.02);
  const shotsBeforeSupport = game.shots;
  key(k.trigger);
  assert.equal(game.shots, shotsBeforeSupport, "Sin agarre delantero no dispara");
  assert.equal(renderer.scene.getObjectByName("support-hand").visible, false);
  key(k.supportGrip);
  frame(0.02);
  key(k.trigger);
  assert.equal(game.ammo, 0);
  key(k.open);
  for (let i = 0; i < 20; i++) frame(0.02);
  assert.equal(game.breakOpen, true, "B desplaza el apoyo y abre con el detector de gesto real");
  const loadingBeforeHelp = game.reloadRemaining;
  key(CONTROLS.help);
  frame(10);
  assert.equal(game.reloadRemaining, loadingBeforeHelp);
  key(CONTROLS.help);
  key(k.open);
  frame(0);
  for (let i = 0; i < 70; i++) frame(0.02);
  assert.equal(game.reloadReady, true);
  assert.equal(game.ammo, 0, "B no carga hasta cerrar");
  release(k.open);
  for (let i = 0; i < 20; i++) frame(0.02);
  assert.equal(game.breakOpen, false);
  assert.equal(game.ammo, SHOTGUN.capacity);
  key(k.open);
  for (let i = 0; i < 20; i++) frame(0.02);
  assert.equal(game.breakOpen, true);
  key(k.toggle);
  frame(0.02);
  assert.equal(game.breakOpen, false, "Desactivar el simulador cancela una apertura pendiente");
  assert.equal(simGun.visible, false);
  grab();
  assert.equal(simGun.visible, true, "Los mandos reales recuperan el control");
  exit();
  enter();
  key(k.toggle);
  frame(0.02);
  assert.equal(simGun.visible, true, "V permite entrar con agarres simulados sujetos");
  frame(10);
  while (game.phase !== "finished") {
    key(CONTROLS.start);
    frame(10);
  }
  key(k.trigger);
  frame(0.02);
  assert.equal(session.introVisible, false);
  assert.equal(session.handSelectionVisible, false);
  assert.equal(session.handedness, "right");
  assert.equal(game.phase, "countdown");
  assert.equal(renderer.scene.getObjectByName("stock-hand").userData.handedness, "right");
  exit();
  key(k.toggle);
  assert.equal(
    renderer.scene.getObjectByName("keyboard-vr-controllers").visible,
    false,
    "Fuera de VR no se muestran los mandos simulados",
  );

  // La extensión dibuja el indicador en una escena distinta a la del juego.
  const emulatorOverlay = new THREE.Scene();
  const overlayRig = new THREE.Group(),
    overlayHandle = new THREE.Group();
  emulatorOverlay.add(overlayRig);
  overlayRig.add(overlayHandle);
  const originIndicator = new THREE.Mesh(
    new THREE.RingGeometry(0.25, 0.27, 32),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  originIndicator.rotation.x = -Math.PI / 2;
  const otherOverlayRing = new THREE.Mesh(
    new THREE.RingGeometry(0.1, 0.12, 32),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  emulatorOverlay.add(originIndicator, otherOverlayRing);
  window.transformHandles = new Map([["right", overlayHandle]]);
  window.CustomWebXRPolyfill = true;
  renderer.xr.viewerPose = {
    position: new THREE.Vector3(0, PLAYER.eyeHeight, 0),
    quaternion: new THREE.Quaternion(),
  };
  enter();
  assert.equal(originIndicator.visible, false, "Se oculta solo el anillo de origen del emulador");
  assert.equal(otherOverlayRing.visible, true, "No se ocultan otros elementos de su capa 3D");
  assert.equal(
    renderer.scene.getObjectByName("shotgun-reticle").visible,
    true,
    "La mira de la escopeta sigue visible",
  );
  const trackedCamera = renderer.camera;
  const headPosition = trackedCamera.getWorldPosition(new THREE.Vector3());
  const stockGrip = renderer.scene.getObjectByName("keyboard-right-grip");
  const frontGrip = renderer.scene.getObjectByName("keyboard-left-grip");
  const supportLocal = () =>
    stockGrip.worldToLocal(frontGrip.getWorldPosition(new THREE.Vector3()));
  const initialSupport = supportLocal();
  const virtualSupport = renderer.scene.getObjectByName("support-hand");
  const initialHand = virtualSupport.getWorldPosition(new THREE.Vector3());
  const pointHead = (pitch, yaw = 0, roll = 0) => {
    renderer.xr.viewerPose.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, roll, "YXZ"));
    frame(0.02);
  };
  pointHead(0, -0.4);
  assert.ok(
    supportLocal().x > initialSupport.x + 0.03,
    "Mirar a la derecha desplaza el apoyo sin flechas",
  );
  assert.ok(
    virtualSupport.getWorldPosition(new THREE.Vector3()).distanceTo(initialHand) > 0.05,
    "La mano visible acompaña al visor en el mismo fotograma",
  );
  pointHead(0, 0.4);
  assert.ok(
    supportLocal().x < initialSupport.x - 0.03,
    "Mirar a la izquierda desplaza el apoyo a la izquierda",
  );
  pointHead(0.6);
  assert.ok(supportLocal().y > initialSupport.y + 0.05, "Mirar arriba eleva el apoyo sin teclas");
  pointHead(-0.6);
  assert.ok(supportLocal().y < initialSupport.y - 0.05, "Mirar abajo baja el apoyo sin teclas");

  const headForward = () =>
    new THREE.Vector3(0, 0, -1).applyQuaternion(
      trackedCamera.getWorldQuaternion(new THREE.Quaternion()),
    );
  for (const pitch of [-1.2, -1.5, -1.7, -2]) {
    pointHead(pitch);
    assert.equal(originIndicator.visible, false, "El anillo no reaparece al superar maxPitch");
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
      trackedCamera.getWorldQuaternion(new THREE.Quaternion()),
    );
    assert.ok(
      up.y >= Math.cos(EMULATED_VIEW.maxPitch) - 1e-8,
      "El horizonte nunca queda invertido",
    );
    assert.ok(headForward().z < 0, "Pasar de la vertical no da media vuelta a la vista");
    assert.ok(
      trackedCamera.getWorldPosition(new THREE.Vector3()).distanceTo(headPosition) < 1e-8,
      "El límite de giro no desplaza al jugador ni lo mete bajo el suelo",
    );
  }
  const lowest = headForward().y;
  pointHead(-1.9);
  assert.ok(
    headForward().y > lowest + 0.01,
    "Volver a subir responde inmediatamente después del límite",
  );
  for (const pitch of [-1, 0, 1, 1.5, 1.7, 2]) {
    pointHead(pitch);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
      trackedCamera.getWorldQuaternion(new THREE.Quaternion()),
    );
    assert.ok(
      up.y >= Math.cos(EMULATED_VIEW.maxPitch) - 1e-8,
      "Mirar arriba tampoco invierte el horizonte",
    );
  }
  assert.ok(
    headForward().y <= Math.sin(EMULATED_VIEW.maxPitch) + 1e-8,
    "La vista tampoco sobrepasa el límite superior",
  );
  const headYaw = () => Math.atan2(-headForward().x, -headForward().z);
  for (const direction of [-1, 1]) {
    exit();
    renderer.xr.viewerPose.quaternion.identity();
    enter();
    for (const yaw of [0.5, 1.2, 1.6, 2, 2.8, 3.2, 4, 5, 6.2, 6.4]) {
      pointHead(0, yaw * direction);
      assert.ok(
        Math.abs(headYaw()) <= EMULATED_VIEW.maxYaw + 1e-8,
        "El giro horizontal se mantiene entre -90° y +90°, incluso tras cruzar una vuelta",
      );
      assert.ok(headForward().z <= 1e-8, "No se puede mirar detrás del jugador");
      assert.ok(
        trackedCamera.getWorldPosition(new THREE.Vector3()).distanceTo(headPosition) < 1e-8,
        "El límite horizontal conserva la posición del visor",
      );
    }
    const limit = headYaw();
    assert.ok(Math.abs(Math.abs(limit) - EMULATED_VIEW.maxYaw) < 1e-8);
    pointHead(0, 6.3 * direction);
    assert.ok(
      Math.abs(headYaw()) < Math.abs(limit) - 0.05,
      "Volver desde el tope horizontal responde inmediatamente",
    );
  }
  exit();
  assert.ok(
    renderer.scene.getObjectByName("player-rig").quaternion.angleTo(new THREE.Quaternion()) < 1e-8,
    "Salir restaura el origen del jugador",
  );
  window.CustomWebXRPolyfill = false;
  assert.equal(originIndicator.visible, true, "Salir restaura el indicador de la extensión");
  renderer.xr.viewerPose.quaternion.setFromEuler(new THREE.Euler(0, 0, 0.4));
  enter();
  assert.equal(
    originIndicator.visible,
    true,
    "El seguimiento nativo no altera la capa del emulador",
  );
  assert.ok(
    Math.abs(
      trackedCamera
        .getWorldQuaternion(new THREE.Quaternion())
        .dot(renderer.xr.viewerPose.quaternion),
    ) >
      1 - 1e-10,
    "El visor real conserva su seguimiento sin el límite del emulador",
  );
  exit();
  delete window.transformHandles;
  console.log(
    "OK: VR; apoyo ligado a la mirada; horizonte estable y límites del emulador; seguimiento nativo intacto; recarga; pausa y selección de lado.",
  );
} finally {
  for (const name of files) {
    try {
      await unlink(join(dir, name));
    } catch {}
  }
  await rmdir(dir);
  delete globalThis.__vrFlow;
}
