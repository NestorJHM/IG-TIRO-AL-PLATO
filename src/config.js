// Parámetros editables del juego. Distancias en metros, tiempos en segundos.
const freeze = value => {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

export const ARCADE = freeze({
  defaultParticipant: "Participante 1",nameMaxLength:40,
  targetsPerTanda: 2,
  countdownSeconds: 2.5,
  minAmmoToStart: 2,
  platePoints: 1,
  perfectDoublePoints: 3,
  perfectShotCount: 2,
  ufoPoints: 5,
  rounds: [
    {name:"Iniciación",tandas:1,minSpeed:14,maxSpeed:16,minAngleDegrees:55,maxAngleDegrees:70},
    {name:"Ritmo",tandas:1,minSpeed:16,maxSpeed:17.5,minAngleDegrees:50,maxAngleDegrees:72},
    {name:"Precisión",tandas:1,minSpeed:17.5,maxSpeed:19,minAngleDegrees:45,maxAngleDegrees:75},
    {name:"Desafío",tandas:1,minSpeed:19,maxSpeed:20.5,minAngleDegrees:42,maxAngleDegrees:75},
    {name:"Experto",tandas:1,minSpeed:20.5,maxSpeed:22,minAngleDegrees:40,maxAngleDegrees:75},
  ],
});

export const CONTROLS = freeze({help:"Tab",start:"KeyS",reload:"KeyR",closeHelp:"Escape",
  labels:{help:"TAB",start:"S",reload:"R"}});
export const DESKTOP = freeze({fireButton:0,defaultHand:"right",aimDistance:30});
export const KEYBOARD_VR = freeze({
  keys:{toggle:"KeyV",trigger:"Space",stockGrip:"KeyG",supportGrip:"KeyH",open:"KeyB",
    left:"ArrowLeft",right:"ArrowRight",up:"ArrowUp",down:"ArrowDown",
    supportUp:"KeyI",supportDown:"KeyK",supportLeft:"KeyJ",supportRight:"KeyL",
    supportForward:"KeyU",supportBack:"KeyO",reset:"KeyC",chooseLeft:"Digit1",chooseRight:"Digit2"},
  labels:{toggle:"V",trigger:"ESPACIO",stockGrip:"G",supportGrip:"H",open:"B",reset:"C",chooseLeft:"1",chooseRight:"2"},
  stock:[0.20,-0.30,-0.25],support:[0,0,-0.40],
  angularSpeed:0.65,maxYaw:1.15,maxPitch:0.95,supportSpeed:0.22,
  supportLimits:{x:0.20,y:0.22,minZ:-0.60,maxZ:-0.22},
  openDrop:0.30,openSpeed:1.5,maxFrameSeconds:0.05,
});
export const RETICLE = freeze({
  color:0xffd05a,hitColor:0x69ff9c,shadowColor:0x101b22,centerColor:0xffffff,
  opacity:1,shadowOpacity:0.95,thickness:0.12,outline:0.07,
  dotRadius:0.09,crossStart:0.18,crossEnd:0.55,crossThickness:0.065,
  segments:64,renderOrder:100,
});
export const SHOTGUN = freeze({
  capacity:2,reloadSeconds:1.2,cooldown:0.3,spreadDegrees:2.4,
  pelletRings:[{count:8,fraction:1/3},{count:12,fraction:2/3},{count:16,fraction:1}],
  rayFar:140,traceDistance:80,traceSeconds:0.1,traceOpacity:0.75,
  flashRadius:0.055,flashStretch:2,flashSeconds:0.07,
  laserDistance:35,laserOpacity:0.6,ringDistance:8,
  recoilDistance:0.045,recoilReturnSpeed:0.25,
  breakAnimationAngle:0.75,hapticHit:0.8,hapticMiss:0.5,hapticMs:80,
  fragmentRadius:0.09,fragmentsPerTarget:12,maxBursts:4,fragmentLifetime:0.8,
  fragmentSpeed:2.4,fragmentDepthSpeed:1,fragmentSpin:5,
});
export const AIM = freeze({baseScale:1,minScale:0.6,maxScale:1.45,
  motionThresholdDegrees:75,motionCeilingDegrees:280,shrinkPerSecond:0.2,
  smoothingSeconds:0.08,growthPerHit:0.16,freezeOnMiss:true,feedbackSeconds:0.35});
export const TWO_HAND = freeze({minDistance:0.18,maxDistance:0.85,
  openAngle:26*Math.PI/180,closeAngle:8*Math.PI/180,debounce:0.12,
  minForwardFraction:0.1,maxOpening:1.05,bendDeadZone:0.05,calibrationAngle:0.1,
  stockAnchor:{x:0,y:-0.025,z:0.045}});
export const DOCK = freeze({width:3.8,plankThickness:0.12,plankDepth:0.52,
  plankCount:21,plankSpacing:0.55,startZ:3,plankY:0.03,
  postWidth:0.22,postHeight:1.2,postY:0.24,postZ:[-2,-7.7]});
export const PLAYER = freeze({
  edgeSetback:1,eyeHeight:1.6,positionX:0,
  baseFov:96,near:0.05,far:240,
});
export const PLAYER_POSITION = freeze({x:PLAYER.positionX,
  y:DOCK.plankY+DOCK.plankThickness/2,
  z:DOCK.startZ-(DOCK.plankCount-1)*DOCK.plankSpacing-DOCK.plankDepth/2+PLAYER.edgeSetback});
export const LAKE = freeze({centerX:-10,centerZ:-25,radiusX:28,radiusZ:24,waterY:-0.18});
export const LAUNCHER_POSITION = freeze({x:20,y:0,z:-20});
export const SUN_POSITION = freeze({x:70,y:65,z:-115});
export const FLIGHT = freeze({gravity:9.81,staggerSeconds:0.15,muzzleOffset:0.8,
  plateTilt:0.35,plateSpin:12,restAngleDegrees:55});
export const MACHINE = freeze({yaw:Math.PI/2,bodySize:[1,0.5,0.9],bodyY:0.45,
  footSize:[0.15,0.2,1.2],footX:0.38,footY:0.1,pivotY:0.85,
  barrelRadii:[0.32,0.36],barrelLength:0.85,barrelY:0.3,
  openingRadius:0.27,openingY:0.726,metal:0x394550,barrel:0xd4a532,opening:0x182028});
export const UFO = freeze({intervalMin:8,intervalMax:12,minX:-40,maxX:40,
  minHeight:9,maxHeight:16,minDepth:-36,maxDepth:-29,minSpeed:24,maxSpeed:34,
  radius:0.65,height:0.16,domeRadius:0.32,domeHeight:0.22,
  bobAmplitude:0.12,bobFrequency:6,spinSpeed:5,lightCount:8,lightRadius:0.055,
  bodyColor:0xb8c9dc,domeColor:0x79f6ed,lightColor:0xff6aab,domeEmission:0.25});
export const CLAY_MODEL = freeze({bodyColor:0xff4b23,rimColor:0xe83919,shininess:35,rimShininess:25,
  segments:64,ringRadius:0.004,ribCount:24,ribRadius:0.003,
  ribStart:{radius:0.15,y:0.060},ribEnd:{radius:0.231,y:0.019},
  profile:[[0,-0.032],[0.20,-0.032],[0.25,-0.025],[0.25,-0.005],
    [0.238,0.004],[0.228,0.018],[0.216,0.023],[0.207,0.038],
    [0.185,0.050],[0.155,0.058],[0.132,0.058],[0.117,0.043],[0,0.043]],
  rings:[[0.241,0.001],[0.219,0.024],[0.189,0.050],[0.136,0.058]]});
export const GUN_MODEL = freeze({
  materials:{steel:{color:0x35434b,shininess:65},wood:{color:0x9e603b,shininess:12},brass:{color:0xe9ba60,shininess:55}},
  boxes:[{size:[0.065,0.13,0.25],position:[0,-0.045,0.17],material:"wood",tilt:-0.15},
    {size:[0.055,0.075,0.16],position:[0,-0.012,0.015],material:"wood",tilt:0},
    {size:[0.085,0.075,0.16],position:[0,0.025,-0.10],material:"steel",tilt:0},
    {size:[0.07,0.135,0.018],position:[0,-0.065,0.29],material:"steel",tilt:0}],
  triggerRadius:0.032,triggerTube:0.004,triggerPosition:[0,-0.04,-0.08],
  hingePosition:[0,0.025,-0.17],barrelOffsets:[-0.021,0.021],barrelRadius:0.018,barrelLength:0.72,barrelY:0.015,barrelZ:-0.31,
  barrelMaterial:{color:0x687a84,shininess:95},
  foreendSize:[0.075,0.055,0.28],foreendPosition:[0,-0.018,-0.22],
  sightRadius:0.008,sightPosition:[0,0.038,-0.65],muzzlePosition:[0,0.015,-0.68]});
export const GUN_VIEW = freeze({
  shoulder:{x:0.28,y:-0.30,z:-0.40},
  bounds:{minSide:0.12,maxSide:0.50,minY:-0.62,maxY:-0.18,minZ:-0.78,maxZ:-0.30},
});
export const VIRTUAL_HANDS = freeze({
  skin:0xc58b65,knuckle:0xb97e5b,nail:0xe2b79a,sleeve:0x40513e,cuff:0x26372c,
  shininess:14,sphereSegments:10,sphereRings:8,cylinderSegments:10,
  palmCenter:[0.052,-0.018,0],palmScale:[0.025,0.036,0.057],
  fingerZ:[-0.034,-0.010,0.014,0.035],fingerRadius:0.007,
  fingerPath:[[0.050,-0.013],[0.021,-0.057],[-0.018,-0.055],[-0.033,-0.032]],
  fingerLengths:[0.96,1,0.94,0.80],fingerTaper:0.12,
  indexPath:[[0.052,-0.008,-0.032],[0.041,-0.020,-0.074],[0.011,-0.043,-0.083],[0.007,-0.030,-0.075]],
  thumbPath:[[0.055,0.004,-0.020],[0.042,0.024,-0.052],[0.008,0.028,-0.061],[-0.012,0.021,-0.054]],
  thumbRadius:0.009,nailScale:[0.007,0.002,0.009],
  wrist:[0.062,-0.035,0.060],wristRadius:0.026,
  cuffStart:[0.073,-0.061,0.090],cuffRadius:0.034,
  stockArmEnd:[0.16,-0.50,0.40],supportArmEnd:[0.20,-0.52,0.40],armRadius:0.065,
  stockPosition:[0.030,0,0.014],supportPosition:[0,-0.018,-0.22],
});
export const HUD = freeze({width:640,height:192,position:{x:0,y:-0.64,z:-1.2},
  worldWidth:0.8,worldHeight:0.24,renderOrder:1000,
  background:"rgba(18,35,39,0.9)",foreground:"#ffffff",muted:"#d4eee5",
  ammoColor:"#ffd17f",emptyColor:"#ff8b67",fontFamily:"system-ui",
  headingSize:27,ammoSize:36,instructionSize:20,headingY:40,ammoY:96,instructionY:151});
export const VR_HELP = freeze({width:1024,height:768,position:{x:0,y:0,z:-1.7},
  worldWidth:1.55,worldHeight:1.1625,padding:48,headingY:68,headingSize:44,
    fontSize:30,lineHeight:44,firstLineY:132,renderOrder:1001});
export const AIM_ALIGNMENT = freeze({distance:30,iterations:4});
export const HAND_SELECTION = freeze({
  position:{x:0,y:0,z:-1.7},width:0.66,height:0.58,gap:0.14,
  textureWidth:640,textureHeight:480,labelSize:78,textSize:31,
  labelY:172,stockY:254,frontY:309,hintY:396,padding:28,
  headingWidth:1.55,headingHeight:0.2,headingY:0.49,headingTextureWidth:1280,headingTextureHeight:160,headingSize:52,
  background:"#153a3c",labelColor:"#ffce80",textColor:"#edf5ee",hintColor:"#bdd2ca",
  normalTint:0xc2d6d0,hoverTint:0xffffff,rayColor:0xffce80,rayOpacity:0.85,rayDistance:3,
  renderOrder:1002,
  choices:[{hand:"left",label:"ZURDO",stock:"izquierda",front:"derecha"},
    {hand:"right",label:"DIESTRO",stock:"derecha",front:"izquierda"}],
});
export const VISUAL = freeze({pixelRatioLimit:2,background:0x97cafa,fogColor:0xadcbdc,
  fogNear:70,fogFar:190,skyLight:0xe1f2ff,groundLight:0x7b8055,ambientIntensity:0.85,
  sunlight:0xffe6bf,sunIntensity:0.85,laser:0x91f4e3,hit:0x9fffc1,
  tracer:0xffe2a0,muzzle:0xffe7a0,clay:0xff4b23,hand:0xb8ece0});

export const SCENERY = freeze({
  seed:1347,random:{multiplier:1664525,increment:1013904223,modulus:4294967296},
  grass:0x7eaa55,sand:0xc4b67f,wood:[0x9d6943,0xb77e50,0xc38a58],rocks:[0x899093,0x9b9797,0x777e8b],
  sun:{radius:6,color:0xffe7a0,textureSize:64,glowInner:5,glowSize:35,
    stops:[[0,"rgba(255,230,160,0.55)"],[0.4,"rgba(255,222,130,0.22)"],[1,"rgba(255,222,130,0)"]]},
  terrainExtent:140,shore:{holeScale:1.045,segments:96,innerScale:0.993,innerDrop:0.04,outerScale:1.046,outerY:0.005},
  water:{deep:[0.10,0.40,0.57],shallow:[0.25,0.65,0.64],edgeStart:0.55,reflection:[0.53,0.76,0.87],
    reflectionPower:3,reflectionStrength:0.42,zFrequency:5,xFrequency:0.7,bendSpeed:0.45,bendSize:1.5,
    speed:0.9,glintPower:24,glintStart:0.1,glintEnd:0.9,glintX:1.8,glintZ:0.3,
    glintColor:[0.13,0.22,0.22],variationX:0.4,variationZ:0.6,variationSpeed:0.5,variationSize:0.015},
  trees:{count:90,jitter:0.12,minRadius:1.15,radiusSpread:0.45,minScale:0.75,scaleSpread:0.9,
    dockClearX:5,dockClearZ:-3,clearX:10,clearMinZ:-32,clearMaxZ:-8,
    trunk:[0.16,0.25,2.2,5],trunkColor:0x785339,foliage:[0x537a42,0x628a49,0x739650],
    cone:[1.4,2.5,6],foliageY:2.1,foliageStep:1.05,foliageShrink:0.18},
  stones:{count:46,minSize:0.45,sizeSpread:1.3,shoreScale:1.018,y:0.1,widthScale:1.5,heightScale:0.8,
    tilt:0.4,frontClearX:23,frontClearZ:-12,machineClearX:10,machineClearZ:-30},
  hills:{count:9,colors:[0x88a16e,0x78966b],startX:-65,stepX:16,y:-1.5,z:-63,zSpread:10,
    minWidth:12,widthSpread:7,minHeight:5,heightSpread:5,depth:10},
  mountains:{count:7,colors:[0x91a7af,0x829cac],minHeight:20,heightSpread:18,startX:-90,stepX:29,
    baseY:-2,z:-105,zSpread:18,minWidth:25,widthSpread:12,depth:17},
  clouds:{count:7,pieces:4,color:0xf6f0e9,startX:-80,stepX:28,pieceX:2.6,y:28,
    yFrequency:3,yRange:8,pieceY:2,z:-95,depthBands:3,depthStep:12,width:4.5,height:2.3,heightSpread:1,depth:2.5},
  reeds:{color:0x6f913c,geometry:[0.08,1.4,3],patches:[[-5,-3.1],[4,-4.5],[-37,-23],[17,-15]],
    count:12,width:1.5,depth:1,y:0.42,tilt:0.45},
  splash:{lifetime:1.5,rings:3,ringInner:0.92,ringColor:0xd7f6ed,ringStart:0.15,ringSpeed:1.1,
    ringStep:0.55,opacity:0.65,opacityStep:0.12,yOffset:0.015,
    dropCount:12,dropRadius:0.065,dropColor:0xbce9e9,dropLifetime:0.7,dropSpeed:0.9,dropSpeedStep:0.4,dropSpeedBands:3,dropUpSpeed:2.8},
});
