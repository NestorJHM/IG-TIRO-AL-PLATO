import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { VRButton } from "https://unpkg.com/three@0.126.0/examples/jsm/webxr/VRButton.js";
import { ARCADE, CONTROLS, FLIGHT, KEYBOARD_VR, LAKE, LAUNCHER_POSITION, MACHINE, PLAYER,
  PLAYER_POSITION, SHOTGUN, SUN_POSITION, VISUAL } from "./config.mjs";
import { sampleLaunch, getFlightDuration, getFlightPosition } from "./trajectory.mjs";
import { createEnvironment } from "./environment.mjs";
import { createShooting } from "./shooting.mjs";
import { createPlate } from "./models.mjs";
import { createBonus } from "./bonus.mjs";
import { ClayGame } from "./game.mjs";
import { VRSessionGate } from "./vr-session.mjs";

const game=new ClayGame();
const session=new VRSessionGate();
const flights=[],pendingLaunches=[],results=[];
const el=id=>document.getElementById(id);
let message="Prepara la escopeta para la primera tanda.";
let previousTime=null,helpVisible=false,recorded=false;
const scene=new THREE.Scene();
scene.background=new THREE.Color(VISUAL.background);
scene.fog=new THREE.Fog(VISUAL.fogColor,VISUAL.fogNear,VISUAL.fogFar);
const playerRig=new THREE.Group();
playerRig.name="player-rig";
playerRig.position.copy(PLAYER_POSITION);
scene.add(playerRig);
const camera=new THREE.PerspectiveCamera(PLAYER.baseFov,window.innerWidth/window.innerHeight,PLAYER.near,PLAYER.far);
camera.position.set(0,PLAYER.eyeHeight,0);
playerRig.add(camera);
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio,VISUAL.pixelRatioLimit));
renderer.setSize(window.innerWidth,window.innerHeight);
renderer.xr.enabled=true;
renderer.xr.setReferenceSpaceType("local-floor");
renderer.domElement.hidden=true;
document.body.appendChild(renderer.domElement);
el("vr-entry").appendChild(VRButton.createButton(renderer));
scene.add(new THREE.HemisphereLight(VISUAL.skyLight,VISUAL.groundLight,VISUAL.ambientIntensity));
const sunlight=new THREE.DirectionalLight(VISUAL.sunlight,VISUAL.sunIntensity);
sunlight.position.copy(SUN_POSITION);
scene.add(sunlight);
const environment=createEnvironment(scene);
const bonus=createBonus(scene);
const launcherPivot=createLauncher();
const shooting=createShooting({scene,camera,renderer,
  getMode:()=>session.mode,
  getTargets:()=>[...flights.map(flight=>flight.mesh),...(bonus.active?[bonus.mesh]:[])],
  getStatus:()=>game,
  requestShot:({inVR})=>{
    if (!session.running || (session.mode==="vr")!==inVR) return false;
    if (["ready","between","finished"].includes(game.phase) && !bonus.active) {
      startTanda();
      return false;
    }
    const result=game.fire({allowBonus:bonus.active});
    if (result.reason) message=result.reason;
    refreshUI();
    return result.fired;
  },
  onHit:target=>{
    if (target===bonus.mesh) { if (bonus.hit()) game.awardUfo(); return; }
    const index=flights.findIndex(flight=>flight.mesh===target);
    if (index<0) return;
    target.visible=false; scene.remove(target); flights.splice(index,1);
    game.resolvePlate(true);
  },
  onShot:(count,details)=>{
    if (game.lastPerfect && details.plates>0) message=`¡Doble perfecto! ${ARCADE.perfectDoublePoints} puntos en la tanda.`;
    else if (count) {
      const points=details.plates*ARCADE.platePoints+details.ufos*ARCADE.ufoPoints;
      message=details.ufos ? `¡Ovni alcanzado! +${points} puntos.` : `¡Acierto! +${points} ${points===1?"punto":"puntos"}.`;
    } else message="Fallo. La mira conserva su tamaño hasta la siguiente tanda.";
    refreshUI();
  },
  onReload:reload,
  onOpenReload:()=>{if(!session.running||!renderer.xr.isPresenting)return;message=game.openAction()?"Mantén abierta mientras carga.":"Escopeta abierta.";refreshUI();},
  onCloseReload:()=>{message=game.closeAction()?"Recarga completa.":"Escopeta cerrada. Comprueba los cartuchos.";refreshUI();},
  onCancelReload:()=>{game.cancelAction();message="Recarga por gesto cancelada al salir de VR.";refreshUI();},
  onStart:()=>{if(helpVisible)toggleHelp(false);startTanda();},
  onToggleHelp:()=>toggleHelp(!helpVisible),
  onChooseHand:chooseHand,
  onMenu:leaveDesktop,
  onSimulationChange:enabled=>{
    game.keyboardVREnabled=enabled;el("keyboard-vr").checked=enabled;refreshUI();
  },
});
el("keyboard-vr").addEventListener("change",()=>shooting.setKeyboardSimulation(el("keyboard-vr").checked));
setText("keyboard-vr-hint",`${KEYBOARD_VR.labels.toggle}: activar o desactivar en VR. Flechas: apuntar · Espacio: disparar · G/H: agarres · B: abrir y soltar para cerrar · C: centrar. El visor real o emulado se inicia con el botón VR.`);

el("participant-input").value=ARCADE.defaultParticipant;
el("participant-input").maxLength=ARCADE.nameMaxLength;
setText("key-hint","Escritorio: apunta con el ratón y dispara con clic izquierdo. VR: usa los dos mandos. La bienvenida pausa la partida.");
setText("match-rules",`${game.roundCount} rondas de dificultad progresiva: ${game.totalTandas} tandas de ${game.roundSize} platos por participante (${game.totalPlates} platos).`);
setText("score-rules",`${ARCADE.platePoints} punto por plato. Doble perfecto: ${ARCADE.perfectDoublePoints} puntos en total al romper ambos con ${ARCADE.perfectShotCount} disparos, sin fallar ni recargar. Ovni: +${ARCADE.ufoPoints} puntos.`);
for (const text of [`${CONTROLS.labels.help}: mostrar u ocultar estas instrucciones; el juego se pausa.`,
  `${CONTROLS.labels.start}: empezar la partida o preparar la siguiente tanda.`,
  `${CONTROLS.labels.reload}: recargar; también puedes abrir y cerrar la escopeta con el mando delantero.`]) {
  const item=document.createElement("li");item.textContent=text;el("keyboard-rules").appendChild(item);
}
setText("aim-rules","Los movimientos bruscos reducen la mira y la dispersión. Acertar las aumenta. Tras fallar, el tamaño se mantiene hasta la siguiente tanda.");
window.addEventListener("resize",()=>{
  camera.aspect=window.innerWidth/window.innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth,window.innerHeight);
});
renderer.xr.addEventListener("sessionstart",()=>{
  session.enter("vr");shooting.resetPose();helpVisible=false;game.helpVisible=false;
  syncSetupState();
  el("welcome").hidden=true;renderer.domElement.hidden=false;
  document.body.classList.add("in-vr");previousTime=null;
  document.body.classList.remove("in-desktop");
  message=game.phase==="ready"?"Pulsa S o el gatillo para empezar y elegir diestro o zurdo.":"Partida reanudada dentro del visor.";
  refreshUI();
});
el("desktop-entry").addEventListener("click",()=>{
  if(renderer.xr.isPresenting)return;
  session.enter("desktop");helpVisible=false;game.helpVisible=false;
  camera.position.set(0,PLAYER.eyeHeight,0);camera.quaternion.identity();camera.scale.setScalar(1);
  camera.fov=PLAYER.baseFov;camera.updateProjectionMatrix();
  shooting.resetPose();syncSetupState();previousTime=null;
  el("welcome").hidden=true;renderer.domElement.hidden=false;
  document.body.classList.add("in-desktop");
  message=game.phase==="ready"?"Pulsa S o clic para empezar y elegir diestro o zurdo.":"Partida reanudada en escritorio.";
  refreshUI();shooting.update(0);
});
el("desktop-menu").addEventListener("click",leaveDesktop);
el("desktop-help-toggle").addEventListener("click",()=>toggleHelp(!helpVisible));
el("desktop-help-close").addEventListener("click",()=>toggleHelp(false));
el("desktop-left").addEventListener("click",()=>chooseHand("left"));
el("desktop-right").addEventListener("click",()=>chooseHand("right"));
renderer.xr.addEventListener("sessionend",()=>{
  session.exit();helpVisible=false;game.helpVisible=false;
  syncSetupState();
  el("welcome").hidden=false;renderer.domElement.hidden=true;
  document.body.classList.remove("in-vr");previousTime=null;
  refreshUI();
});
document.addEventListener("visibilitychange",()=>{previousTime=null;shooting.resetMotion();});
refreshUI();
renderer.setAnimationLoop(time=>{
  if(!session.active||(session.mode==="vr"&&!renderer.xr.isPresenting)){previousTime=null;return;}
  const delta=previousTime===null?0:Math.max(0,(time-previousTime)/1000);
  previousTime=time;
  if (session.running) {
    if(session.pendingStart&&!session.choosingHand&&shooting.isReady())completeStart();
    updateGame(delta);environment.update(delta);
    bonus.update(delta,!["ready","finished"].includes(game.phase),["countdown","playing"].includes(game.phase));
  }
  game.bonusActive=bonus.active;
  shooting.update(helpVisible?0:delta);
  renderer.render(scene,camera);
});

function setText(id,text) { const element=el(id);if(element.textContent!==text)element.textContent=text; }
function toggleHelp(show) {
  if(!session.active)return;
  session.setHelp(show);helpVisible=session.helpVisible;game.helpVisible=helpVisible;
  previousTime=null;shooting.resetMotion();
  refreshUI();
}
function startTanda() {
  if (!session.running || !["ready","between","finished"].includes(game.phase)) return;
  if(game.breakOpen||game.reloadRemaining>0||(game.phase!=="finished"&&game.ammo<ARCADE.minAmmoToStart)) {
    message=game.breakOpen?"Cierra la escopeta antes de empezar.":
      game.reloadRemaining>0?"Espera a que termine la recarga.":`Carga los ${SHOTGUN.capacity} cartuchos antes de empezar.`;
    refreshUI();return;
  }
  session.requestStart(game.phase==="finished");syncSetupState();
  if(session.choosingHand)message=session.mode==="desktop"?"Elige DIESTRO o ZURDO con un clic.":"Elige DIESTRO o ZURDO apuntando al recuadro y pulsando el gatillo.";
  else if(shooting.isReady())completeStart();
  else message="Sujeta la culata y el guardamanos: calibrando hacia el centro del visor.";
  refreshUI();
}
function syncSetupState() {
  game.handedness=session.handedness;
  game.handSelectionVisible=session.active&&session.choosingHand;
  game.startPending=session.pendingStart;
}
function completeStart() {
  const fresh=["ready","finished"].includes(game.phase);
  if (fresh) game.participantName=el("participant-input").value.trim()||ARCADE.defaultParticipant;
  if (game.advance()) {
    session.completeStart();syncSetupState();
    if (fresh) {bonus.reset();recorded=false;}
    message=`Prepárate, ${game.participantName}.`;
  } else message=game.breakOpen?"Cierra la escopeta antes de empezar.":
    game.reloadRemaining>0?"Espera a que termine la recarga.":`Carga los ${SHOTGUN.capacity} cartuchos antes de empezar.`;
  refreshUI();
}
function chooseHand(hand) {
  if(!session.chooseHand(hand))return;
  syncSetupState();
    message=session.mode==="desktop"?"Ratón: apuntar · clic: disparar · R: recargar.":game.keyboardVREnabled?"Mandos con teclado: flechas para apuntar, Espacio para disparar. TAB muestra las teclas.":
    `Elegido ${hand==="left"?"zurdo":"diestro"}. Sujeta la culata y el guardamanos para calibrar la puntería.`;
  refreshUI();
}
function leaveDesktop() {
  if(session.mode!=="desktop")return;
  session.exit();helpVisible=false;game.helpVisible=false;syncSetupState();previousTime=null;
  document.body.classList.remove("in-desktop");
  el("welcome").hidden=false;renderer.domElement.hidden=true;shooting.update(0);refreshUI();
}
function reload() { if(!session.running)return;if(game.reload())message="Recargando…";refreshUI(); }
function refreshUI() {
  const desktop=session.mode==="desktop";
  el("desktop-ui").hidden=!desktop;
  el("desktop-hand-menu").hidden=!desktop||!session.choosingHand||helpVisible;
  el("desktop-help").hidden=!desktop||!helpVisible;
  el("desktop-hud").hidden=!desktop||helpVisible||session.choosingHand;
  setText("score-info",`${game.score} puntos`);
  setText("round-info",`${game.participantName} · Ronda ${game.roundIndex+1}/${game.roundCount} · ${game.difficulty.name} · Tanda ${game.launchedTandas}/${game.totalTandas}`);
  setText("ammo-info",game.reloadReady?"Recarga lista · Cierra la escopeta":game.reloadRemaining>0?
    `Recargando… ${game.reloadRemaining.toFixed(1)} s`:`Cartuchos: ${game.ammo}/${SHOTGUN.capacity}`);
  let text=`Pulsa ${CONTROLS.labels.start} para empezar.`;
  if(game.phase==="countdown")text=`Lanzamiento en ${Math.ceil(game.countdown)}…`;
  if(game.phase==="playing")text=`Platos pendientes: ${game.remaining}.`;
  if(game.phase==="between")text=`Tanda terminada. Recarga y pulsa ${CONTROLS.labels.start} para continuar.`;
  if(game.phase==="finished")text=`Final: ${game.score} puntos · ${game.hits}/${game.totalPlates} platos · ${game.perfectDoubles} dobles perfectos · ${game.ufoHits} ovnis.`;
  setText("launch-info",text);setText("shot-info",message);
  setText("desktop-score",`RONDA ${game.roundIndex+1}/${game.roundCount} · ${game.score} PUNTOS`);
  setText("desktop-ammo",game.reloadRemaining>0?`RECARGANDO… ${game.reloadRemaining.toFixed(1)} s`:`CARTUCHOS ${game.ammo}/${SHOTGUN.capacity}`);
  setText("desktop-status",text);
  setText("desktop-feedback",message);
  el("bonus-info").hidden=!bonus.active;
  if(bonus.active)setText("bonus-info",`¡Ovni en el cielo! +${ARCADE.ufoPoints} puntos.`);
  el("participant-input").disabled=!["ready","finished"].includes(game.phase);
  el("session-summary").hidden=game.launchedTandas===0;
  const welcomeText=game.phase==="finished"?"Partida terminada. Consulta tus resultados y elige un modo para jugar con un nuevo participante.":
    game.phase==="ready"?"Elige escritorio o VR. Después de empezar podrás elegir diestro o zurdo antes de la primera tanda.":
    "Partida en pausa. Elige escritorio o VR para continuar desde donde la dejaste.";
  setText("session-message",welcomeText);
  if(game.phase==="finished"&&!recorded){
    recorded=true;
    results.push({name:game.participantName,score:game.score,plates:`${game.hits}/${game.totalPlates}`,doubles:game.perfectDoubles,ufos:game.ufoHits});
    const row=document.createElement("tr");
    for(const value of Object.values(results[results.length-1])){const cell=document.createElement("td");cell.textContent=value;row.appendChild(cell);}
    el("results-body").appendChild(row);el("results-section").hidden=false;
  }
}
function updateGame(delta) {
  const loading=game.reloadRemaining>0;
  const wave=game.tick(delta);
  if(loading&&game.reloadRemaining===0)message=game.reloadReady?"Cartuchos preparados: cierra la escopeta.":"Recarga completa.";
  if(wave){
    shooting.beginTanda();
    for(let i=0;i<wave;i++){
      const launch=sampleLaunch(game.difficulty);
      launch.angle=THREE.MathUtils.degToRad(game.difficulty.minAngleDegrees+(i+Math.random())/wave*
        (game.difficulty.maxAngleDegrees-game.difficulty.minAngleDegrees));
      pendingLaunches.push({...launch,delay:i*FLIGHT.staggerSeconds});
    }
    message=`¡Tanda ${game.launchedTandas}: ${wave} platos!`;
  }
  for(let i=pendingLaunches.length-1;i>=0;i--){
    pendingLaunches[i].delay-=delta;
    if(pendingLaunches[i].delay<=0){launchPlate(pendingLaunches[i]);pendingLaunches.splice(i,1);}
  }
  for(let i=flights.length-1;i>=0;i--){
    const flight=flights[i];flight.elapsed+=delta;
    if(flight.elapsed>=flight.duration){
      environment.splash(getFlightPosition(flight.origin,flight.speed,flight.angle,flight.duration));
      flight.mesh.visible=false;scene.remove(flight.mesh);flights.splice(i,1);game.resolvePlate(false);continue;
    }
    flight.mesh.position.copy(getFlightPosition(flight.origin,flight.speed,flight.angle,flight.elapsed));
    flight.mesh.rotation.y=flight.elapsed*FLIGHT.plateSpin;
  }
  refreshUI();
}
function launchPlate({angle,speed}) {
  launcherPivot.rotation.x=angle-Math.PI/2;launcherPivot.updateWorldMatrix(true,false);
  const origin=launcherPivot.localToWorld(new THREE.Vector3(0,FLIGHT.muzzleOffset,0));
  const mesh=createPlate();mesh.userData.kind="plate";mesh.position.copy(origin);mesh.rotation.x=FLIGHT.plateTilt;
  scene.add(mesh);flights.push({mesh,origin,angle,speed,elapsed:0,duration:getFlightDuration(origin.y-LAKE.waterY,speed,angle)});
}
function createLauncher() {
  const machine=new THREE.Group();machine.position.copy(LAUNCHER_POSITION);machine.rotation.y=MACHINE.yaw;scene.add(machine);
  const metal=new THREE.MeshPhongMaterial({color:MACHINE.metal});
  const body=new THREE.Mesh(new THREE.BoxGeometry(...MACHINE.bodySize),metal);body.position.y=MACHINE.bodyY;machine.add(body);
  for(const x of [-MACHINE.footX,MACHINE.footX]){
    const foot=new THREE.Mesh(new THREE.BoxGeometry(...MACHINE.footSize),metal);foot.position.set(x,MACHINE.footY,0);machine.add(foot);
  }
  const pivot=new THREE.Group();pivot.position.y=MACHINE.pivotY;machine.add(pivot);
  const barrel=new THREE.Mesh(new THREE.CylinderGeometry(...MACHINE.barrelRadii,MACHINE.barrelLength,24),new THREE.MeshPhongMaterial({color:MACHINE.barrel}));
  barrel.position.y=MACHINE.barrelY;pivot.add(barrel);
  const opening=new THREE.Mesh(new THREE.CircleGeometry(MACHINE.openingRadius,24),new THREE.MeshPhongMaterial({color:MACHINE.opening}));
  opening.rotation.x=-Math.PI/2;opening.position.y=MACHINE.openingY;pivot.add(opening);
  pivot.rotation.x=THREE.MathUtils.degToRad(FLIGHT.restAngleDegrees)-Math.PI/2;
  return pivot;
}
