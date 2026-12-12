// Ejecutar con: node tests/two-hand.integration.js
// Usa temporalmente la misma versión de Three.js que el navegador; necesita Internet.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, unlink, rmdir, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const url = "https://unpkg.com/three@0.126.0/build/three.module.js";
const response = await fetch(url);
assert.ok(response.ok);
const dir = await mkdtemp(join(tmpdir(), "clay-two-hand-test-"));
const files = [
  "three.js",
  ...(await readdir(new URL("../src/", import.meta.url))).filter((name) => name.endsWith(".js")),
];
try {
  await writeFile(join(dir, "package.json"), JSON.stringify({ type: "module" }));
  await writeFile(join(dir, "three.js"), await response.text());
  for (const file of files.slice(1)) {
    const source = await readFile(new URL(`../src/${file}`, import.meta.url), "utf8");
    await writeFile(
      join(dir, file),
      source.replaceAll(url, pathToFileURL(join(dir, "three.js")).href),
    );
  }
  const load = (file) => import(pathToFileURL(join(dir, file)).href);
  const THREE = await load("three.js");
  const { ClayGame } = await load("game.js");
  const { createPlate } = await load("models.js");
  const { createPlateField } = await load("plates.js");
  const { createShooting } = await load("shooting.js");
  const { createBonus } = await load("bonus.js");
  const {
    AIM_ALIGNMENT,
    ARCADE,
    GUN_MODEL,
    GUN_VIEW,
    KEYBOARD_VR,
    LEVELS,
    PLAYER,
    PLAYER_POSITION,
    UFO,
  } = await load("config.js");
  const { GunViewPose } = await load("gun-view.js");
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
  // La geometría y los impactos usan el mismo tamaño, también al salir de la máquina.
  for (const level of LEVELS) {
    const levelScene = new THREE.Scene();
    const field = createPlateField({ scene: levelScene, onMiss() {}, onSplash() {} });
    field.schedule(1, ARCADE.rounds[0], level.plateDiameter);
    field.update(0);
    const plate = field.targets[0];
    plate.rotation.set(0, 0, 0);
    const size = new THREE.Box3().setFromObject(plate).getSize(new THREE.Vector3());
    assert.ok(Math.abs(size.x - level.plateDiameter) < 1e-6, level.name);
    assert.ok(Math.abs(size.z - level.plateDiameter) < 1e-6, level.name);
    const center = plate.getWorldPosition(new THREE.Vector3());
    const ray = new THREE.Raycaster(
      center.clone().add(new THREE.Vector3(0, 2, 0)),
      new THREE.Vector3(0, -1, 0),
    );
    assert.ok(ray.intersectObject(plate, true).length > 0, "El centro del plato recibe impactos");
    ray.ray.origin.x += level.plateDiameter * 0.6;
    assert.equal(
      ray.intersectObject(plate, true).length,
      0,
      "Fuera del tamaño visible no hay impactos",
    );
  }
  const crosshair = { dataset: {}, style: {}, hidden: false };
  const keyboard = new Map(),
    listeners = new Map();
  globalThis.document = {
    getElementById: () => crosshair,
    addEventListener: (type, fn) => keyboard.set(type, fn),
    createElement: () => ({
      getContext: () => ({ clearRect() {}, fillRect() {}, fillText() {} }),
    }),
  };
  const canvas = {
    addEventListener: (type, fn) => listeners.set(type, fn),
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 1280,
      height: 720,
    }),
  };
  const controllers = [new THREE.Group(), new THREE.Group()];
  const grips = [new THREE.Group(), new THREE.Group()];
  const xr = new THREE.EventDispatcher();
  xr.isPresenting = false;
  xr.getController = (i) => controllers[i];
  xr.getControllerGrip = (i) => grips[i];
  const scene = new THREE.Scene();
  const playerRig = new THREE.Group();
  playerRig.position.copy(PLAYER_POSITION);
  scene.add(playerRig);
  const camera = new THREE.PerspectiveCamera(70, 1280 / 720, 0.1, 240);
  camera.position.set(0, 1.6, 0);
  playerRig.add(camera);
  camera.lookAt(0, 6, -20);
  // Tres blancos en esta prueba física para mantener la tanda abierta durante la recarga.
  const game = new ClayGame({
    ...ARCADE,
    targetsPerTanda: 3,
    rounds: [ARCADE.rounds[0]],
  });
  const session = {
    handedness: "right",
    handSelectionVisible: false,
    helpVisible: false,
  };
  game.advance();
  game.tick(ARCADE.countdownSeconds);
  const targets = [
    [0.2, 1.365, -20],
    [4, 1.365, -20],
    [7, 1.365, -20],
  ].map((pos) => {
    const plate = createPlate();
    plate.position.set(...pos);
    plate.position.add(playerRig.position);
    plate.rotation.x = Math.PI / 2;
    scene.add(plate);
    return plate;
  });
  camera.updateWorldMatrix(true, false);
  const centerTarget = camera
    .getWorldPosition(new THREE.Vector3())
    .addScaledVector(
      new THREE.Vector3(0, 0, -1).applyQuaternion(
        camera.getWorldQuaternion(new THREE.Quaternion()),
      ),
      AIM_ALIGNMENT.distance,
    );
  targets[0].position.copy(centerTarget);
  let shots = 0,
    opens = 0,
    closes = 0,
    pcReloads = 0,
    cancels = 0,
    starts = 0,
    helpToggles = 0;
  let bonus = null;
  const choices = [];
  const shooting = createShooting({
    scene,
    camera,
    renderer: { xr, domElement: canvas },
    getTargets: () => targets.filter((target) => target.visible),
    getStatus: () => game,
    getSession: () => session,
    requestShot: () => game.fire().fired,
    onHit: (target) => {
      if (target.userData.kind === "ufo") {
        if (bonus.hit()) game.awardUfo();
        return;
      }
      target.visible = false;
      game.resolvePlate(true);
    },
    onShot: () => shots++,
    onReload: () => {
      pcReloads++;
      game.reload();
    },
    onOpenReload: () => {
      opens++;
      game.openAction();
    },
    onCloseReload: () => {
      closes++;
      game.closeAction();
    },
    onCancelReload: () => {
      cancels++;
      game.cancelAction();
    },
    onStart: () => starts++,
    onToggleHelp: () => helpToggles++,
    onChooseHand: (hand) => {
      choices.push(hand);
      session.handedness = hand;
      session.handSelectionVisible = false;
    },
  });
  const tick = (delta) => {
    game.tick(delta);
    shooting.update(delta);
    scene.updateMatrixWorld(true);
  };
  const keyR = () =>
    keyboard.get("keydown")({
      code: "KeyR",
      target: { tagName: "BODY" },
      preventDefault() {},
    });
  const event = (hand, type) => controllers[hand].dispatchEvent({ type });
  const countNamed = (name) => {
    let count = 0;
    scene.traverse((o) => {
      if (o.name === name) count++;
    });
    return count;
  };
  tick(0);
  const gun = scene.getObjectByName("player-shotgun");
  const model = scene.getObjectByName("shotgun");
  const hinge = model.children.find((o) => o.isGroup);
  assert.equal(grips[0].children.length, 0, "No se dibujan modelos de mandos");
  assert.equal(grips[1].children.length, 0);
  const hud = scene.getObjectByName("player-status");
  assert.equal(countNamed("shotgun"), 1);
  assert.equal(countNamed("player-status"), 1);
  assert.equal(hud.parent, camera);
  assert.equal(hud.visible, false);
  assert.equal(gun.visible, false, "No hay arma visible fuera de VR");
  assert.equal(listeners.has("pointerdown"), false, "No se registra disparo con ratón");
  assert.equal(listeners.has("pointermove"), false, "No se registra puntería con ratón");
  keyboard.get("keydown")({
    code: "KeyS",
    target: { tagName: "BODY" },
    preventDefault() {},
  });
  keyboard.get("keydown")({
    code: "Tab",
    target: { tagName: "BODY" },
    preventDefault() {},
  });
  assert.equal(starts, 0);
  assert.equal(helpToggles, 0, "Las teclas de juego no funcionan fuera de VR");
  xr.isPresenting = true;
  controllers[0].dispatchEvent({
    type: "connected",
    data: { targetRayMode: "tracked-pointer", handedness: "left" },
  });
  controllers[1].dispatchEvent({
    type: "connected",
    data: { targetRayMode: "tracked-pointer", handedness: "right" },
  });
  grips[1].position.set(0.2, 1.3, -0.25);
  grips[0].position.set(0.2, 1.3, -0.65);
  tick(0.02);
  assert.equal(countNamed("stock-hand"), 1);
  assert.equal(countNamed("support-hand"), 1);
  assert.equal(scene.getObjectByName("stock-hand").parent, model);
  assert.equal(
    scene.getObjectByName("support-hand").parent,
    hinge,
    "El apoyo acompaña los cañones al abrir",
  );
  assert.equal(scene.getObjectByName("stock-hand").userData.handedness, "right");
  assert.equal(scene.getObjectByName("support-hand").userData.handedness, "left");
  assert.equal(gun.parent, scene);
  assert.equal(
    grips[0].parent,
    playerRig,
    "Los mandos usan el mismo origen desplazado que el visor",
  );
  assert.equal(hud.visible, true);
  assert.ok(
    hud.position.x < 0 && hud.position.y < 0 && hud.position.z < -1,
    "HUD inferior izquierdo",
  );
  for (const choice of ["left", "right"]) {
    session.handSelectionVisible = true;
    tick(0);
    const card = scene.getObjectByName(`hand-choice-${choice}`);
    assert.equal(card.parent.visible, true);
    controllers[1].position.copy(grips[1].position);
    const target = card.getWorldPosition(new THREE.Vector3());
    const origin = controllers[1].getWorldPosition(new THREE.Vector3());
    controllers[1].quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, -1),
      target.sub(origin).normalize(),
    );
    event(1, "selectstart");
    assert.equal(session.handedness, choice);
    assert.equal(game.ammo, 2);
  }
  assert.deepEqual(choices, ["left", "right"]);
  tick(0);
  keyboard.get("keydown")({
    code: "KeyS",
    target: { tagName: "BODY" },
    preventDefault() {},
  });
  assert.equal(starts, 1);
  session.helpVisible = true;
  tick(0);
  assert.equal(
    scene.getObjectByName("vr-instructions").visible,
    true,
    "TAB tiene instrucciones dentro del visor",
  );
  assert.equal(hud.visible, false);
  session.helpVisible = false;
  tick(0);
  event(1, "selectstart");
  assert.equal(shots, 0, "No dispara sin agarrar");
  event(1, "squeezestart");
  tick(0.02);
  event(1, "selectstart");
  assert.equal(shots, 0, "No dispara con una mano");
  event(0, "squeezestart");
  tick(0.02);
  assert.equal(scene.getObjectByName("stock-hand").visible, true);
  assert.equal(scene.getObjectByName("support-hand").visible, true);
  const neutralRotation = gun.quaternion.clone();
  const muzzle = hinge.children.find((o) => o.type === "Object3D");
  const muzzlePosition = muzzle.getWorldPosition(new THREE.Vector3());
  const muzzleDirection = new THREE.Vector3(0, 0, -1).applyQuaternion(
    muzzle.getWorldQuaternion(new THREE.Quaternion()),
  );
  const headDirection = new THREE.Vector3(0, 0, -1).applyQuaternion(
    camera.getWorldQuaternion(new THREE.Quaternion()),
  );
  const centerDistance =
    centerTarget.clone().sub(muzzlePosition).dot(headDirection) /
    muzzleDirection.dot(headDirection);
  const projected = muzzlePosition
    .clone()
    .addScaledVector(muzzleDirection, centerDistance)
    .project(camera);
  near(projected.x, 0);
  near(projected.y, 0);
  // Regresión visual: comprobar encuadre y oclusión, además de la dirección del disparo.
  const priorFov = camera.fov;
  camera.fov = PLAYER.baseFov;
  camera.updateProjectionMatrix();
  const barrels = hinge.children.filter((o) => o.name === "shotgun-barrel");
  assert.equal(barrels.length, 2);
  const viewRay = new THREE.Raycaster(),
    eye = camera.getWorldPosition(new THREE.Vector3());
  let visibleBarrelSamples = 0;
  for (const barrel of barrels) {
    const ends = [-0.5, 0.5].map((t) =>
      barrel.localToWorld(new THREE.Vector3(0, GUN_MODEL.barrelLength * t, 0)).project(camera),
    );
    for (const point of ends)
      assert.ok(
        Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1,
        "Los cañones quedan dentro del encuadre",
      );
    assert.ok(ends[0].distanceTo(ends[1]) > 0.08, "El cañón tiene longitud visible en pantalla");
    for (const fraction of [-0.45, -0.25, 0, 0.25, 0.45]) {
      const sample = barrel.localToWorld(
        new THREE.Vector3(0, GUN_MODEL.barrelLength * fraction, 0),
      );
      viewRay.set(eye, sample.sub(eye).normalize());
      if (viewRay.intersectObject(model, true)[0]?.object.name === "shotgun-barrel")
        visibleBarrelSamples++;
    }
  }
  assert.ok(visibleBarrelSamples >= 3, "La culata y las manos no ocultan los cañones");
  camera.fov = priorFov;
  camera.updateProjectionMatrix();
  const viewPose = new GunViewPose();
  const physicalStock = grips[1].getWorldPosition(new THREE.Vector3()),
    physicalRotation = new THREE.Quaternion();
  for (const side of ["right", "left"]) {
    const anchor = viewPose.calibrate(camera, physicalStock, physicalRotation, side);
    const local = camera.worldToLocal(anchor.clone());
    near(local.x, (side === "left" ? -1 : 1) * GUN_VIEW.shoulder.x);
    near(local.y, GUN_VIEW.shoulder.y);
    near(local.z, GUN_VIEW.shoulder.z);
    const movement = new THREE.Vector3(0.01, -0.01, -0.01);
    const moved = viewPose.update(camera, physicalStock.clone().add(movement), physicalRotation);
    assert.ok(
      moved.distanceTo(anchor.clone().add(movement)) < 1e-8,
      "La pose conserva la traslación del mando",
    );
    const clipped = camera.worldToLocal(
      viewPose.update(camera, camera.getWorldPosition(new THREE.Vector3()), physicalRotation),
    );
    assert.ok(
      clipped.z <= GUN_VIEW.bounds.maxZ + 1e-8,
      "El arma se mantiene delante del plano cercano",
    );
  }
  assert.equal(opens, 0, "Agarrar no recarga");
  event(0, "selectstart");
  assert.equal(shots, 0, "El apoyo no dispara");
  event(1, "selectstart");
  assert.equal(shots, 1);
  assert.equal(game.hits, 1, "Acierto con escopeta a dos manos");
  assert.equal(game.ammo, 1);
  tick(0.31);
  grips[0].position.y = 1.42;
  tick(0.1);
  const expectedRotation = new THREE.Quaternion()
    .setFromRotationMatrix(
      new THREE.Matrix4().lookAt(grips[1].position, grips[0].position, new THREE.Vector3(0, 1, 0)),
    )
    .multiply(neutralRotation);
  near(Math.abs(gun.quaternion.dot(expectedRotation)), 1);
  assert.equal(opens, 0, "Levantar el apoyo apunta");
  grips[0].position.y = 1.3;
  tick(0.1);
  event(1, "selectstart");
  assert.equal(game.ammo, 0);
  assert.equal(shots, 2);
  grips[0].position.y = 1.04;
  tick(0.06);
  assert.equal(opens, 0);
  tick(0.07);
  assert.equal(opens, 1);
  assert.equal(game.breakOpen, true);
  assert.ok(hinge.rotation.x < -0.45, "Los cañones basculan");
  assert.ok(
    gun.quaternion.angleTo(neutralRotation) < 0.1,
    "Culata estable respecto a su calibración",
  );
  tick(0.5);
  event(1, "selectstart");
  assert.equal(shots, 2);
  grips[0].position.y = 1.3;
  tick(0.13);
  assert.equal(closes, 1);
  assert.equal(game.ammo, 0, "Cerrar pronto no regala cartuchos");
  grips[0].position.y = 1.04;
  tick(0.13);
  assert.equal(opens, 2);
  tick(0.6);
  tick(0.6);
  assert.equal(game.reloadReady, true);
  assert.equal(game.ammo, 0, "Falta cerrar");
  event(0, "squeezeend");
  tick(0.1);
  event(1, "selectstart");
  assert.equal(shots, 2);
  assert.equal(game.breakOpen, true);
  event(0, "squeezestart");
  tick(0.1);
  assert.equal(closes, 1, "Reagarrar no cierra");
  grips[0].position.y = 1.3;
  tick(0.13);
  assert.equal(game.ammo, 2);
  assert.equal(game.breakOpen, false);
  assert.equal(closes, 2);
  event(1, "selectstart");
  assert.equal(shots, 3);
  tick(0.31);
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.7);
  grips[1].position.set(1, 1.4, -0.3);
  grips[1].quaternion.copy(turn);
  grips[0].position.copy(
    new THREE.Vector3(0, 0, -0.4).applyQuaternion(turn).add(grips[1].position),
  );
  tick(0.2);
  assert.equal(opens, 2, "Girar ambas manos no recarga");
  const aim = new THREE.Vector3(0, 0, -1).applyQuaternion(gun.quaternion);
  near(
    aim.dot(new THREE.Vector3(0, 0, -1).applyQuaternion(turn.clone().multiply(neutralRotation))),
    1,
  );
  targets[1].position.copy(muzzle.getWorldPosition(new THREE.Vector3())).addScaledVector(aim, 20);
  targets[1].quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim.clone().negate());
  event(1, "selectstart");
  assert.equal(game.hits, 2, "El apoyo dirige el disparo");
  assert.equal(game.ammo, 0);
  tick(0.31);
  grips[0].visible = false;
  tick(0.1);
  assert.equal(
    scene.getObjectByName("support-hand").visible,
    false,
    "El apoyo desaparece si pierde seguimiento",
  );
  event(1, "selectstart");
  assert.equal(shots, 4, "Sin seguimiento no dispara");
  grips[0].visible = true;
  grips[0].position.copy(
    new THREE.Vector3(0, -0.26, -0.4).applyQuaternion(turn).add(grips[1].position),
  );
  tick(0.13);
  assert.equal(game.breakOpen, true);
  tick(1.2);
  assert.equal(game.reloadReady, true);
  xr.isPresenting = false;
  xr.dispatchEvent({ type: "sessionend" });
  tick(0);
  assert.equal(cancels, 1);
  assert.equal(game.ammo, 0, "Salir de VR no completa una recarga abierta");
  assert.equal(gun.parent, scene);
  assert.equal(gun.visible, false);
  assert.equal(hud.visible, false);
  assert.equal(countNamed("shotgun"), 1);
  assert.equal(countNamed("player-status"), 1);
  keyR();
  assert.equal(pcReloads, 0, "R no recarga fuera de VR");
  xr.isPresenting = true;
  keyR();
  assert.equal(pcReloads, 1);
  tick(1.2);
  assert.equal(game.ammo, 2);
  grips[0].quaternion.identity();
  grips[1].quaternion.identity();
  grips[0].position.set(0, 1.3, 0);
  grips[1].position.set(0, 1.3, -0.4);
  session.handedness = "left";
  event(0, "squeezestart");
  event(1, "squeezestart");
  tick(0.1);
  assert.equal(countNamed("stock-hand"), 1, "Cambiar de mano no duplica el modelo");
  assert.equal(countNamed("support-hand"), 1);
  assert.equal(scene.getObjectByName("stock-hand").userData.handedness, "left");
  assert.equal(scene.getObjectByName("support-hand").userData.handedness, "right");
  event(1, "selectstart");
  assert.equal(game.ammo, 2, "El segundo agarre es apoyo");
  event(0, "selectstart");
  assert.equal(game.ammo, 1, "Permite culata en la mano izquierda");
  keyR();
  assert.equal(pcReloads, 2, "R también recarga en VR");
  tick(1.2);
  assert.equal(game.ammo, 2);
  bonus = createBonus(scene);
  bonus.update(UFO.intervalMax + 1, true);
  targets.push(bonus.mesh);
  assert.equal(bonus.active, true);
  assert.equal(bonus.mesh.visible, true);
  const stockWorld = grips[0].getWorldPosition(new THREE.Vector3());
  const ufoAim = bonus.mesh.position.clone().sub(stockWorld).normalize();
  const leftCalibration = gun.quaternion.clone();
  grips[0].quaternion
    .setFromUnitVectors(new THREE.Vector3(0, 0, -1), ufoAim)
    .multiply(leftCalibration.invert());
  const rawForward = new THREE.Vector3(0, 0, -1).applyQuaternion(grips[0].quaternion);
  grips[1].position.copy(grips[0].position).addScaledVector(rawForward, 0.4);
  tick(0.31);
  const previousScore = game.score,
    previousRemaining = game.remaining;
  event(0, "selectstart");
  assert.equal(bonus.active, false, "Se acierta al modelo real del ovni");
  assert.equal(game.score, previousScore + ARCADE.ufoPoints);
  assert.equal(game.remaining, previousRemaining);
  tick(0.31);
  event(0, "selectstart");
  assert.equal(game.score, previousScore + ARCADE.ufoPoints, "Sin bonificación duplicada");

  const press = (code) =>
    keyboard.get("keydown")({
      code,
      target: { tagName: "BODY" },
      preventDefault() {},
    });
  const release = (code) => keyboard.get("keyup")({ code });
  const aimFrames = (count) => {
    for (let i = 0; i < count; i++) shooting.update(0.05);
  };
  const keys = KEYBOARD_VR.keys;
  shooting.setKeyboardSimulation(true);
  for (const side of ["right", "left"]) {
    game.reset();
    game.advance();
    game.tick(ARCADE.countdownSeconds);
    session.handedness = side;
    shooting.resetPose();
    shooting.update(0);
    const stock = scene.getObjectByName(`keyboard-${side}-grip`);
    const front = scene.getObjectByName(`keyboard-${side === "right" ? "left" : "right"}-grip`);
    const supportPosition = () => stock.worldToLocal(front.getWorldPosition(new THREE.Vector3()));
    const neutralSupport = supportPosition();

    press(keys.right);
    aimFrames(25);
    release(keys.right);
    assert.ok(
      supportPosition().x > neutralSupport.x + 0.08,
      "Apuntar a la derecha desplaza también el apoyo",
    );
    press(keys.up);
    aimFrames(25);
    release(keys.up);
    assert.ok(
      supportPosition().y > neutralSupport.y + 0.07,
      "Apuntar arriba eleva también el apoyo",
    );

    const automaticSupport = supportPosition();
    press(keys.supportRight);
    press(keys.supportUp);
    aimFrames(2);
    release(keys.supportRight);
    release(keys.supportUp);
    assert.ok(
      supportPosition().x > automaticSupport.x + 0.01,
      "L se suma al acompañamiento automático",
    );
    assert.ok(
      supportPosition().y > automaticSupport.y + 0.01,
      "I conserva el ajuste fino del apoyo",
    );

    press(keys.down);
    aimFrames(60);
    release(keys.down);
    assert.ok(supportPosition().y < neutralSupport.y - 0.06, "El apoyo baja al apuntar abajo");
    assert.equal(game.breakOpen, false, "Apuntar no abre la escopeta");
    assert.equal(
      shooting.isReady(),
      true,
      "El acompañamiento permite disparar también al apuntar abajo",
    );
    press(keys.trigger);
    assert.equal(game.ammo, 1, "El disparo sigue disponible con el apoyo desplazado");
    press(keys.open);
    aimFrames(20);
    release(keys.open);
    assert.equal(game.breakOpen, true, "B sigue abriendo la escopeta después de apuntar");
  }
  console.log(
    "OK: calibración del cañón al centro del visor; roles diestro/zurdo; puntería libre; apoyo automático y manual; recarga; HUD inferior izquierdo; ovni +5 sin duplicados.",
  );
} finally {
  for (const file of [...files, "package.json"]) {
    try {
      await unlink(join(dir, file));
    } catch {}
  }
  await rmdir(dir);
}
