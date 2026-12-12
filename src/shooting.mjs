import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { createShotgun } from "./models.mjs";
import { SHOTGUN } from "./game.mjs";
import { TwoHandGesture } from "./two-hand.mjs";
import { AdaptiveAim } from "./aim.mjs";
import { createHandSelection } from "./hand-selection.mjs";
import { calibrateAim } from "./aim-alignment.mjs";
import { GunViewPose } from "./gun-view.mjs";
import { createVirtualHands } from "./virtual-hands.mjs";
import { createReticle } from "./reticle.mjs";
import { KeyboardVRControllers } from "./keyboard-vr.mjs";
import { CONTROLS, DESKTOP, FLIGHT, GUN_MODEL, GUN_VIEW, HAND_SELECTION, HUD, KEYBOARD_VR, TWO_HAND, VISUAL, VR_HELP } from "./config.mjs";

export function createPelletDirections(forward,scale=1) {
  const center = forward.clone().normalize();
  const reference = Math.abs(center.y) > 0.95 ? new THREE.Vector3(1,0,0) : new THREE.Vector3(0,1,0);
  const right = new THREE.Vector3().crossVectors(center,reference).normalize();
  const up = new THREE.Vector3().crossVectors(right,center).normalize();
  const directions = [center];
  for (const {count,fraction} of SHOTGUN.pelletRings) {
    const theta = THREE.MathUtils.degToRad(SHOTGUN.spreadDegrees*fraction*scale);
    for (let i=0;i<count;i++) {
      const phi = i/count*Math.PI*2;
      directions.push(center.clone().multiplyScalar(Math.cos(theta))
        .addScaledVector(right,Math.cos(phi)*Math.sin(theta))
        .addScaledVector(up,Math.sin(phi)*Math.sin(theta)).normalize());
    }
  }
  return directions;
}

export function createShooting({scene,camera,renderer,getTargets,requestShot,onHit,onShot,onReload,
  onOpenReload,onCloseReload,onCancelReload,getStatus,onStart,onToggleHelp,onChooseHand,onMenu,
  getMode=()=>renderer.xr.isPresenting?"vr":null,onSimulationChange}) {
  const desktop=()=>getMode()==="desktop"&&!renderer.xr.isPresenting;
  const active=()=>renderer.xr.isPresenting||desktop();
  const pointer=new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  raycaster.far = SHOTGUN.rayFar;
  const quaternion = new THREE.Quaternion();
  const localForward = new THREE.Vector3(0,0,-1);
  const gesture = new TwoHandGesture();
  const adaptiveAim = new AdaptiveAim();
  let lastInVR=renderer.xr.isPresenting;
  const hands = [];
  const simulator=new KeyboardVRControllers(scene);
  let activeHandedness=null;
  let calibrated=false;
  const aimCorrection=new THREE.Quaternion();
  const viewPose=new GunViewPose();
  let virtualHands=null;
  let rig = {valid:false,canFire:false,opening:0};
  const stockPosition = new THREE.Vector3();
  const frontPosition = new THREE.Vector3();
  const stockForward = new THREE.Vector3();
  const stockUp = new THREE.Vector3();
  const stockRotation = new THREE.Quaternion();
  const stockOffset = new THREE.Quaternion();
  const aimRotation = new THREE.Quaternion();
  const bendRotation = new THREE.Quaternion();
  const aimMatrix = new THREE.Matrix4();
  const stockAnchor = new THREE.Vector3().copy(TWO_HAND.stockAnchor);
  const muzzleFromStock=new THREE.Vector3().fromArray(GUN_MODEL.hingePosition)
    .add(new THREE.Vector3().fromArray(GUN_MODEL.muzzlePosition)).sub(stockAnchor);
  const hudCanvas = document.createElement("canvas");
  hudCanvas.width = HUD.width;
  hudCanvas.height = HUD.height;
  const hudContext = hudCanvas.getContext("2d");
  const hudTexture = new THREE.CanvasTexture(hudCanvas);
  const hudMaterial = new THREE.MeshBasicMaterial({map:hudTexture,transparent:true,depthTest:false,depthWrite:false,fog:false});
  let previousHUD = "";

  function createWeapon(parent) {
    const pivot = new THREE.Group();
    pivot.name = "player-shotgun";
    const {model,hinge,muzzle} = createShotgun();
    pivot.add(model);
    parent.add(pivot);
    const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(SHOTGUN.flashRadius,0),
      new THREE.MeshBasicMaterial({color:VISUAL.muzzle}));
    flash.scale.z = SHOTGUN.flashStretch;
    flash.visible = false;
    muzzle.add(flash);
    const laser = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,0,-1)]),
      new THREE.LineBasicMaterial({color:VISUAL.laser,transparent:true,opacity:SHOTGUN.laserOpacity}));
    laser.scale.z = SHOTGUN.laserDistance;
    muzzle.add(laser);
    const radius = SHOTGUN.ringDistance*Math.tan(THREE.MathUtils.degToRad(SHOTGUN.spreadDegrees));
    const reticle=createReticle(radius),spreadRing=reticle.group;
    spreadRing.position.z = -SHOTGUN.ringDistance;
    muzzle.add(spreadRing);
    const weapon = {pivot,model,hinge,muzzle,flash,laser,spreadRing,reticle,flashTime:0,inputSource:null};
    return weapon;
  }

  if (!camera.parent) scene.add(camera);
  const handSelection=createHandSelection(camera);
  // Ambos modos comparten el arma y sus efectos.
  const weapon = createWeapon(scene);
  weapon.pivot.visible=false;
  weapon.laser.visible = weapon.spreadRing.visible = false;
  const hud = new THREE.Mesh(new THREE.PlaneGeometry(HUD.worldWidth,HUD.worldHeight),hudMaterial);
  hud.name = "player-status";
  hud.position.copy(HUD.position);
  hud.renderOrder = HUD.renderOrder;
  hud.visible = false;
  camera.add(hud);
  const helpCanvas=document.createElement("canvas");
  helpCanvas.width=VR_HELP.width;helpCanvas.height=VR_HELP.height;
  const helpContext=helpCanvas.getContext("2d");
  const helpTexture=new THREE.CanvasTexture(helpCanvas);
  const helpPanel=new THREE.Mesh(new THREE.PlaneGeometry(VR_HELP.worldWidth,VR_HELP.worldHeight),
    new THREE.MeshBasicMaterial({map:helpTexture,transparent:true,depthTest:false,depthWrite:false,fog:false}));
  helpPanel.name="vr-instructions";
  helpPanel.position.copy(VR_HELP.position);helpPanel.renderOrder=VR_HELP.renderOrder;
  helpPanel.visible=false;camera.add(helpPanel);
  let previousHelp="";

  for (let i=0;i<2;i++) {
    const controller = renderer.xr.getController(i);
    const grip = renderer.xr.getControllerGrip(i);
    const menuRay=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,0,-1)]),
      new THREE.LineBasicMaterial({color:HAND_SELECTION.rayColor,transparent:true,opacity:HAND_SELECTION.rayOpacity}));
    menuRay.visible=false;controller.add(menuRay);
    const hand = {controller,grip,menuRay,inputSource:null,held:false};
    hands.push(hand);
    controller.addEventListener("connected",event => {
      hand.inputSource = event.data;
    });
    controller.addEventListener("disconnected",() => {
      hand.inputSource = null;
      hand.held = false;
    });
    controller.addEventListener("selectstart",() => {
      if (!renderer.xr.isPresenting || simulator.enabled || getStatus().helpVisible) return;
      syncHandedness();
      if(getStatus().handSelectionVisible) {
        handSelection.setVisible(true);
        const choice=handSelection.select(controller);
        if(choice)onChooseHand?.(choice);
        return;
      }
      if(!activeHandedness) {onStart?.();return;}
      if(hand!==getHandPair().stock)return;
      triggerVR();
    });
    controller.addEventListener("squeezestart",() => {
      if (!renderer.xr.isPresenting || hand.inputSource?.targetRayMode !== "tracked-pointer") return;
      hand.held = true;
    });
    controller.addEventListener("squeezeend",() => {
      hand.held = false;
    });
    (camera.parent || scene).add(controller,grip);
  }

  function getHandPair() {
    const connected = (simulator.enabled&&renderer.xr.isPresenting?simulator.hands:hands).filter(hand => hand.inputSource?.targetRayMode === "tracked-pointer");
    const side=activeHandedness||getStatus().handedness;
    const stock=connected.find(hand=>hand.inputSource.handedness===(side||"right"));
    return {stock,front:connected.find(hand=>hand!==stock&&hand.inputSource.handedness===(side==="left"?"right":"left"))};
  }

  function triggerVR() {
    if(!renderer.xr.isPresenting||getStatus().helpVisible||getStatus().handSelectionVisible)return;
    if(!getStatus().handedness||["ready","between","finished"].includes(getStatus().phase)){onStart?.();return;}
    updateVRPose(0);if(!rig.canFire)return;
    scene.updateMatrixWorld(true);
    weapon.muzzle.getWorldPosition(raycaster.ray.origin);weapon.muzzle.getWorldQuaternion(quaternion);
    raycaster.ray.direction.copy(localForward).applyQuaternion(quaternion).normalize();shoot(weapon);
  }

  function resetTracking() {
    if(getStatus().breakOpen||getStatus().reloadMode==="gesture")onCancelReload?.();
    calibrated=false;aimCorrection.identity();stockOffset.identity();gesture.reset();viewPose.reset();adaptiveAim.resetMotion();
    weapon.hinge.rotation.x=0;weapon.model.position.z=0;
  }
  function setKeyboardSimulation(enabled) {
    if(simulator.enabled===Boolean(enabled))return;
    resetTracking();simulator.setEnabled(enabled);
    handSelection.setKeyboardMode(simulator.enabled);
    for(const hand of hands)hand.held=false;
    onSimulationChange?.(simulator.enabled);
  }

  function syncHandedness() {
    const selected=getStatus().handedness||(desktop()?DESKTOP.defaultHand:null);
    if(selected===activeHandedness)return;
    activeHandedness=selected;calibrated=false;aimCorrection.identity();stockOffset.identity();gesture.reset();
    viewPose.reset();
    if(virtualHands){weapon.model.remove(virtualHands.stock);weapon.hinge.remove(virtualHands.support);virtualHands=null;}
    if(selected){virtualHands=createVirtualHands(selected);weapon.model.add(virtualHands.stock);weapon.hinge.add(virtualHands.support);}
    weapon.model.position.z=0;weapon.hinge.rotation.x=0;adaptiveAim.resetMotion();
  }

  function updateDesktopPose() {
    syncHandedness();camera.updateWorldMatrix(true,false);
    const anchor=camera.localToWorld(new THREE.Vector3(GUN_VIEW.shoulder.x*(activeHandedness==="left"?-1:1),GUN_VIEW.shoulder.y,GUN_VIEW.shoulder.z));
    raycaster.setFromCamera(pointer,camera);
    const target=raycaster.ray.at(DESKTOP.aimDistance,new THREE.Vector3());
    weapon.pivot.quaternion.copy(calibrateAim(camera,anchor,new THREE.Quaternion(),muzzleFromStock,target));
    weapon.pivot.position.copy(anchor).sub(stockAnchor.clone().applyQuaternion(weapon.pivot.quaternion));
    weapon.pivot.visible=true;weapon.inputSource=null;
    rig={valid:true,canFire:!getStatus().handSelectionVisible&&!getStatus().helpVisible,opening:0};
    if(virtualHands)virtualHands.stock.visible=virtualHands.support.visible=true;
    weapon.laser.visible=weapon.spreadRing.visible=rig.canFire;
    weapon.hinge.rotation.x=0;
    weapon.pivot.updateWorldMatrix(true,true);
  }

  function movePointer(event) {
    const rect=renderer.domElement.getBoundingClientRect();
    pointer.set(THREE.MathUtils.clamp((event.clientX-rect.left)/rect.width*2-1,-1,1),
      THREE.MathUtils.clamp(1-(event.clientY-rect.top)/rect.height*2,-1,1));
  }
  renderer.domElement.addEventListener("pointermove",event=>{
    if(desktop()&&!getStatus().helpVisible&&!getStatus().handSelectionVisible)movePointer(event);
  });
  renderer.domElement.addEventListener("pointerdown",event=>{
    if(!desktop()||event.button!==DESKTOP.fireButton||getStatus().helpVisible||getStatus().handSelectionVisible)return;
    event.preventDefault?.();
    if(["ready","between","finished"].includes(getStatus().phase)){onStart?.();return;}
    movePointer(event);updateDesktopPose();
    weapon.muzzle.getWorldPosition(raycaster.ray.origin);weapon.muzzle.getWorldQuaternion(quaternion);
    raycaster.ray.direction.copy(localForward).applyQuaternion(quaternion).normalize();
    shoot(weapon);
  });

  function updateVRPose(delta) {
    simulator.update(camera,getStatus().handedness,delta,renderer.xr.isPresenting,Boolean(getStatus().helpVisible));
    if (weapon.pivot.parent !== scene) scene.add(weapon.pivot);
    syncHandedness();
    if(!activeHandedness||getStatus().handSelectionVisible) {
      weapon.pivot.visible=false;rig={valid:false,canFire:false,opening:0};
      return;
    }
    const {stock,front} = getHandPair();
    const tracked = Boolean(stock && front && stock.grip.visible && front.grip.visible);
    if (!stock || !stock.grip.visible || !stock.held) {
      weapon.pivot.visible = false;
      rig = gesture.update({stock:{x:0,y:0,z:0},front:{x:0,y:0,z:0},forward:{x:0,y:0,z:-1},up:{x:0,y:1,z:0},held:Boolean(stock?.held && front?.held),tracked:false},delta);
      return;
    }
    stock.grip.updateWorldMatrix(true,false);
    stock.grip.getWorldPosition(stockPosition);
    stock.grip.getWorldQuaternion(stockRotation);
    stockForward.copy(localForward).applyQuaternion(stockRotation);
    stockUp.set(0,1,0).applyQuaternion(stockRotation);
    if (front) {
      front.grip.updateWorldMatrix(true,false);
      front.grip.getWorldPosition(frontPosition);
    } else frontPosition.copy(stockPosition);
    rig = gesture.update({stock:stockPosition,front:frontPosition,forward:stockForward,up:stockUp,
      held:Boolean(stock.held && front?.held),tracked},delta);
    if (rig.opened) onOpenReload();
    if (rig.closed) onCloseReload();
    let viewAnchor;
    if (rig.valid) {
      aimMatrix.lookAt(stockPosition,frontPosition,stockUp);
      aimRotation.setFromRotationMatrix(aimMatrix);
      if(!calibrated) {
        viewAnchor=viewPose.calibrate(camera,stockPosition,stockRotation,activeHandedness);
        aimCorrection.copy(calibrateAim(camera,viewAnchor,aimRotation,muzzleFromStock));
        calibrated=true;weapon.model.position.z=0;
      } else viewAnchor=viewPose.update(camera,stockPosition,stockRotation);
      aimRotation.multiply(aimCorrection);
      // La mano delantera mueve los cañones; la culata no cae con ellos.
      const bend = Math.max(0,rig.opening-TWO_HAND.bendDeadZone);
      bendRotation.setFromAxisAngle(new THREE.Vector3(1,0,0),bend);
      weapon.pivot.quaternion.copy(aimRotation).multiply(bendRotation);
      weapon.hinge.rotation.x = -bend;
      if (!gesture.open && rig.opening < TWO_HAND.calibrationAngle) {
        stockOffset.copy(stockRotation).invert().multiply(weapon.pivot.quaternion);
      }
    } else {
      if(!calibrated){weapon.pivot.visible=false;return;}
      viewAnchor=viewPose.update(camera,stockPosition,stockRotation);
      weapon.pivot.quaternion.copy(stockRotation).multiply(stockOffset);
    }
    weapon.pivot.visible = true;
    weapon.pivot.position.copy(viewAnchor).sub(stockAnchor.clone().applyQuaternion(weapon.pivot.quaternion));
    if(virtualHands){
      virtualHands.stock.visible=Boolean(stock.held&&stock.grip.visible);
      virtualHands.support.visible=Boolean(front?.held&&front.grip.visible);
    }
    weapon.inputSource = stock.inputSource;
    weapon.laser.visible = weapon.spreadRing.visible = rig.canFire;
    weapon.pivot.updateWorldMatrix(true,true);
  }

  const pelletCount = createPelletDirections(localForward).length;
  const traceGeometry = new THREE.BufferGeometry();
  traceGeometry.setAttribute("position",new THREE.Float32BufferAttribute(new Float32Array(pelletCount*6),3));
  const trace = new THREE.LineSegments(traceGeometry,new THREE.LineBasicMaterial({
    color:VISUAL.tracer,transparent:true,opacity:1,depthWrite:false}));
  trace.frustumCulled = false;
  trace.visible = false;
  scene.add(trace);
  let traceTime = 0;
  const pieces = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(SHOTGUN.fragmentRadius,0),
    new THREE.MeshPhongMaterial({color:VISUAL.clay}),SHOTGUN.fragmentsPerTarget*SHOTGUN.maxBursts);
  pieces.frustumCulled = false;
  pieces.visible = false;
  scene.add(pieces);
  let bursts = [];
  const dummy = new THREE.Object3D();

  function targetsForRaycast() {
    const targets = getTargets().filter(target => target.visible);
    for (const target of targets) target.updateWorldMatrix(true,true);
    return targets;
  }

  function shoot(weapon) {
    if (!active() || getStatus().helpVisible) return;
    // Una descarga consume un cartucho, aunque se lancen muchos perdigones.
    if (!requestShot({inVR:renderer.xr.isPresenting})) return;
    const targets = targetsForRaycast();
    const targetSet = new Set(targets);
    const centralDirection = raycaster.ray.direction.clone();
    const directions = createPelletDirections(centralDirection,adaptiveAim.scale);
    const start = weapon.muzzle.getWorldPosition(new THREE.Vector3());
    const hits = new Map();
    const positions = traceGeometry.attributes.position;
    directions.forEach((pellet,index) => {
      raycaster.ray.direction.copy(pellet);
      const intersection = raycaster.intersectObjects(targets,true)[0];
      const end = intersection ? intersection.point : raycaster.ray.at(SHOTGUN.traceDistance,new THREE.Vector3());
      positions.setXYZ(index*2,start.x,start.y,start.z);
      positions.setXYZ(index*2+1,end.x,end.y,end.z);
      if (intersection) {
        let target = intersection.object;
        while (target && !targetSet.has(target)) target = target.parent;
        if (target) hits.set(target,intersection);
      }
    });
    raycaster.ray.direction.copy(centralDirection);
    positions.needsUpdate = true;
    trace.material.color.setHex(hits.size ? VISUAL.hit : VISUAL.tracer);
    trace.material.opacity = SHOTGUN.traceOpacity;
    trace.visible = true;
    traceTime = SHOTGUN.traceSeconds;
    weapon.flashTime = SHOTGUN.flashSeconds;
    weapon.flash.visible = true;
    weapon.model.position.z = SHOTGUN.recoilDistance;
    for (const [target,intersection] of hits) {
      bursts.push({origin:target.position.clone(),age:0});
      onHit(target,intersection);
    }
    bursts = bursts.slice(-SHOTGUN.maxBursts);
    adaptiveAim.recordShot(hits.size);
    onShot(hits.size,{plates:[...hits.keys()].filter(target=>target.userData.kind!=="ufo").length,
      ufos:[...hits.keys()].filter(target=>target.userData.kind==="ufo").length});
    const actuator = weapon.inputSource?.gamepad?.hapticActuators?.[0];
    if (actuator?.pulse) {
      try { actuator.pulse(hits.size ? SHOTGUN.hapticHit : SHOTGUN.hapticMiss,SHOTGUN.hapticMs)?.catch?.(() => {}); }
      catch { /* La vibración es opcional. */ }
    }
  }

  document.addEventListener("keydown",event => {
    if (!active() || event.isComposing) return;
    if (event.target?.isContentEditable || ["INPUT","TEXTAREA"].includes(event.target?.tagName)) return;
    if(renderer.xr.isPresenting&&event.code===KEYBOARD_VR.keys.toggle) {
      event.preventDefault();if(!event.repeat)setKeyboardSimulation(!simulator.enabled);return;
    }
    if(renderer.xr.isPresenting&&simulator.enabled&&!getStatus().helpVisible) {
      const k=KEYBOARD_VR.keys;
      if(getStatus().handSelectionVisible&&[k.chooseLeft,k.chooseRight].includes(event.code)) {
        event.preventDefault();if(!event.repeat)onChooseHand?.(event.code===k.chooseLeft?"left":"right");return;
      }
      if(event.code===k.trigger){event.preventDefault();if(!event.repeat)triggerVR();return;}
      if(!getStatus().handSelectionVisible&&simulator.keyDown(event.code,event.repeat,getStatus().handedness||"right")) {
        event.preventDefault();if(event.code===k.reset&&!event.repeat)resetTracking();return;
      }
    }
    if(event.repeat)return;
    if (event.code===CONTROLS.help || (event.code===CONTROLS.closeHelp && getStatus().helpVisible)) {
      event.preventDefault();simulator.clearKeys(); onToggleHelp?.(); return;
    }
    if(desktop()&&event.code===CONTROLS.closeHelp){event.preventDefault();onMenu?.();return;}
    if (event.code===CONTROLS.start) { event.preventDefault(); onStart?.(); }
    if (event.code===CONTROLS.reload) { event.preventDefault(); onReload(); }
  });
  document.addEventListener("keyup",event=>simulator.keyUp(event.code));
  document.addEventListener("visibilitychange",()=>simulator.clearKeys());
  globalThis.window?.addEventListener("blur",()=>simulator.clearKeys());
  renderer.xr.addEventListener("sessionend",() => {
    if (getStatus().breakOpen || getStatus().reloadMode === "gesture") onCancelReload();
    gesture.reset();
    rig = {valid:false,canFire:false,opening:0};
    calibrated=false;aimCorrection.identity();
    viewPose.reset();
    stockOffset.identity();
    weapon.hinge.rotation.x = 0;
    for (const hand of hands) hand.held = false;
    simulator.reset();simulator.root.visible=false;
    weapon.pivot.visible=false;
    weapon.laser.visible=weapon.spreadRing.visible=false;
    hud.visible=helpPanel.visible=false;
    handSelection.setVisible(false);
    for (const hand of hands) hand.menuRay.visible=false;
    adaptiveAim.resetMotion();
  });

  function updateHelp(status) {
    const controls=simulator.enabled?[
      "VR con teclado · V: volver a los mandos reales",
      "1: zurdo · 2: diestro · S / Espacio: empezar",
      "Flechas: apuntar · Espacio: gatillo de la culata",
      "G / H: soltar o agarrar culata / guardamanos",
      "I K / J L / U O: apoyo arriba-abajo / lados / fondo",
      `B: mantener abierta ${SHOTGUN.reloadSeconds} s; soltar para cerrar`,
      "R: recarga automática · C: centrar los mandos",
    ]:[
      status.handedness?`Culata: mano ${status.handedness==="left"?"izquierda":"derecha"}. Mantén su agarre.`:"Antes de jugar, elige DIESTRO o ZURDO.",
      "La otra mano dirige el guardamanos con su agarre.",
      "Gatillo de la culata: empezar, disparar o avanzar.",
      "Recarga: baja el guardamanos para abrir.",
      `Mantén abierta ${SHOTGUN.reloadSeconds} s y vuelve a subirlo para cerrar.`,
      "V: activar simulación de mandos con teclado",
    ];
    const lines=[
      `${status.roundCount} rondas · ${status.totalTandas} tandas de ${status.roundSize} platos`,
      `Cada plato acertado: ${status.options.platePoints} punto`,
      `Dos platos con dos disparos limpios: ${status.options.perfectDoublePoints} puntos en total`,
      `Ovni: +${status.options.ufoPoints} puntos`,
      ...controls,
      `${CONTROLS.labels.start}: empezar · ${CONTROLS.labels.reload}: recargar`,
      "Mover mucho la mira la reduce; acertar la aumenta.",
      `${CONTROLS.labels.help}: cerrar instrucciones y continuar`,
    ];
    const key=lines.join("|");
    if(key===previousHelp)return;
    previousHelp=key;
    helpContext.clearRect(0,0,VR_HELP.width,VR_HELP.height);
    helpContext.fillStyle=HUD.background;helpContext.fillRect(0,0,VR_HELP.width,VR_HELP.height);
    helpContext.fillStyle=HUD.foreground;helpContext.textAlign="left";
    helpContext.font=`bold ${VR_HELP.headingSize}px ${HUD.fontFamily}`;
    helpContext.fillText("Instrucciones · partida en pausa",VR_HELP.padding,VR_HELP.headingY,VR_HELP.width-VR_HELP.padding*2);
    helpContext.font=`${VR_HELP.fontSize}px ${HUD.fontFamily}`;
    lines.forEach((line,i)=>helpContext.fillText(line,VR_HELP.padding,VR_HELP.firstLineY+i*VR_HELP.lineHeight,VR_HELP.width-VR_HELP.padding*2));
    helpTexture.needsUpdate=true;
  }

  function updateHUD(status) {
    const pair = getHandPair();
    const gripInstruction = simulator.enabled?"G: AGARRAR CULATA · H: AGARRAR GUARDAMANOS":!pair.stock?.held ? `AGARRA LA CULATA CON LA ${status.handedness==="left"?"IZQUIERDA":"DERECHA"}` :
      !pair.front?.held ? "AGARRA EL GUARDAMANOS CON LA OTRA MANO" : "COLOCA LA MANO DE APOYO DELANTE";
    const line = !status.handedness ? "S O GATILLO: EMPEZAR Y ELEGIR MANO" :
      status.reloadRemaining > 0 ? `${status.reloadMode==="timed"?"RECARGANDO":"MANTEN ABIERTA"} · ${status.reloadRemaining.toFixed(1)} s` :
      status.reloadReady ? "SUBE LA MANO DELANTERA PARA CERRAR" :
      status.breakOpen ? "CIERRA LA ESCOPETA" :
      renderer.xr.isPresenting && !rig.valid ? gripInstruction :
      renderer.xr.isPresenting && !rig.canFire ? "CIERRA LOS CANONES PARA DISPARAR" :
      status.phase === "finished" ? `${status.score} PUNTOS · S: NUEVA PARTIDA` :
      status.ammo < status.options.minAmmoToStart && ["ready","between"].includes(status.phase) ? "R O GESTO: RECARGAR" :
      status.ammo === 0 ? "R O GESTO: RECARGAR" :
      status.bonusActive ? `OVNI +${status.options.ufoPoints} · GATILLO: DISPARAR` :
      ["ready","between"].includes(status.phase) ? "S O GATILLO: EMPEZAR TANDA" :
      status.phase === "countdown" ? "PREPARATE…" : "GATILLO: DISPARAR";
    const key = `${status.roundIndex}|${status.ammo}|${status.score}|${line}|${simulator.enabled}`;
    if (key === previousHUD) return;
    previousHUD = key;
    hudContext.clearRect(0,0,HUD.width,HUD.height);
    hudContext.fillStyle = HUD.background;
    hudContext.fillRect(0,0,HUD.width,HUD.height);
    hudContext.textAlign = "center";
    hudContext.fillStyle = HUD.muted;
    hudContext.font = `bold ${HUD.headingSize}px ${HUD.fontFamily}`;
    hudContext.fillText(`${simulator.enabled?"TECLADO · ":""}RONDA ${status.roundIndex+1}/${status.roundCount} · ${status.score} PUNTOS`,HUD.width/2,HUD.headingY);
    hudContext.fillStyle = status.ammo ? HUD.ammoColor : HUD.emptyColor;
    hudContext.font = `bold ${HUD.ammoSize}px ${HUD.fontFamily}`;
    hudContext.fillText(`CARTUCHOS ${status.ammo}/${SHOTGUN.capacity}`,HUD.width/2,HUD.ammoY);
    hudContext.fillStyle = HUD.foreground;
    hudContext.font = `${HUD.instructionSize}px ${HUD.fontFamily}`;
    hudContext.fillText(line,HUD.width/2,HUD.instructionY);
    hudTexture.needsUpdate = true;
  }

  return {
    isReady() {
      if(desktop()){updateDesktopPose();return Boolean(getStatus().handedness)&&!getStatus().handSelectionVisible;}
      if(!renderer.xr.isPresenting||getStatus().handSelectionVisible||!getStatus().handedness)return false;
      updateVRPose(0);return calibrated&&rig.canFire;
    },
    beginTanda() { adaptiveAim.beginTanda(); },
    resetMotion() { adaptiveAim.resetMotion(); },
    resetPose() {calibrated=false;viewPose.reset();gesture.reset();pointer.set(0,0);simulator.reset();adaptiveAim.resetMotion();},
    setKeyboardSimulation,
    update(delta) {
      const inVR = renderer.xr.isPresenting;
      const status = getStatus();
      if (inVR!==lastInVR) { adaptiveAim.resetMotion(); lastInVR=inVR; }
      handSelection.setVisible(inVR&&Boolean(status.handSelectionVisible)&&!status.helpVisible);
      handSelection.update(simulator.enabled?[]:hands);
      if(simulator.enabled)for(const hand of hands)hand.menuRay.visible=false;
      hud.visible = inVR && !status.helpVisible && !status.handSelectionVisible;
      helpPanel.visible=inVR && Boolean(status.helpVisible);
      if (inVR) {
        updateVRPose(delta);
      } else if(desktop()) {
        updateDesktopPose();
      } else {
        simulator.root.visible=false;
        weapon.pivot.visible = false;
        weapon.laser.visible = weapon.spreadRing.visible = false;
        adaptiveAim.resetMotion();
        return;
      }
      updateHUD(status);
      if(helpPanel.visible)updateHelp(status);
      const reloadProgress = status.reloadRemaining > 0 ? 1-status.reloadRemaining/SHOTGUN.reloadSeconds : 0;
      {
        if (status.reloadMode==="timed") weapon.hinge.rotation.x = -Math.sin(reloadProgress*Math.PI)*SHOTGUN.breakAnimationAngle;
        weapon.flashTime = Math.max(0,weapon.flashTime-delta);
        weapon.flash.visible = weapon.flashTime > 0;
        weapon.model.position.z = Math.max(0,weapon.model.position.z-delta*SHOTGUN.recoilReturnSpeed);
      }
      if (status.phase==="playing" && !status.breakOpen && !status.reloadRemaining && !status.helpVisible) {
        if (rig.canFire) {
          weapon.pivot.updateWorldMatrix(true,true);
          weapon.muzzle.getWorldQuaternion(quaternion);
          adaptiveAim.update(localForward.clone().applyQuaternion(quaternion),delta);
        }
      } else adaptiveAim.resetMotion();
      const spreadAngle=THREE.MathUtils.degToRad(SHOTGUN.spreadDegrees*adaptiveAim.scale);
      weapon.spreadRing.scale.setScalar(Math.tan(spreadAngle)/Math.tan(THREE.MathUtils.degToRad(SHOTGUN.spreadDegrees)));
      const ringDistance=desktop()?DESKTOP.aimDistance:SHOTGUN.ringDistance;
      weapon.spreadRing.position.z=-ringDistance;
      weapon.spreadRing.scale.multiplyScalar(ringDistance/SHOTGUN.ringDistance);
      if (weapon.pivot.visible && rig.canFire) {
        weapon.pivot.updateWorldMatrix(true,true);
        weapon.muzzle.getWorldPosition(raycaster.ray.origin);
        weapon.muzzle.getWorldQuaternion(quaternion);
        raycaster.ray.direction.copy(localForward).applyQuaternion(quaternion).normalize();
        const intersection = raycaster.intersectObjects(targetsForRaycast(),true)[0];
        weapon.laser.scale.z = intersection ? intersection.distance : SHOTGUN.laserDistance;
        weapon.laser.material.color.setHex(intersection ? VISUAL.hit : VISUAL.laser);
        weapon.reticle.setHit(Boolean(intersection));
      }
      if (trace.visible) {
        traceTime = Math.max(0,traceTime-delta);
        trace.material.opacity = traceTime/SHOTGUN.traceSeconds*SHOTGUN.traceOpacity;
        trace.visible = traceTime > 0;
      }
      bursts = bursts.filter(burst => { burst.age += delta; return burst.age < SHOTGUN.fragmentLifetime; });
      pieces.visible = bursts.length > 0;
      pieces.count = bursts.length*SHOTGUN.fragmentsPerTarget;
      bursts.forEach((burst,j) => {
        for (let i=0;i<SHOTGUN.fragmentsPerTarget;i++) {
          const angle = i/SHOTGUN.fragmentsPerTarget*Math.PI*2;
          dummy.position.set(burst.origin.x+Math.cos(angle)*burst.age*SHOTGUN.fragmentSpeed,
            burst.origin.y+Math.sin(angle)*burst.age*SHOTGUN.fragmentSpeed-FLIGHT.gravity/2*burst.age**2,
            burst.origin.z+Math.sin(i*SHOTGUN.fragmentSpin)*burst.age*SHOTGUN.fragmentDepthSpeed);
          dummy.rotation.set(i+burst.age*SHOTGUN.fragmentSpin,i*2,burst.age*SHOTGUN.fragmentSpin);
          dummy.scale.setScalar(1-burst.age/SHOTGUN.fragmentLifetime);
          dummy.updateMatrix();
          pieces.setMatrixAt(j*SHOTGUN.fragmentsPerTarget+i,dummy.matrix);
        }
      });
      if (pieces.visible) pieces.instanceMatrix.needsUpdate = true;
    },
  };
}
