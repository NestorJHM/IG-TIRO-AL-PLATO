import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { LAKE, SUN_POSITION, isInsideLake } from "./world.js";
import { DOCK, FLIGHT, SCENERY as C } from "./config.js";

// Geometría sencilla y materiales compartidos: el paisaje también funciona en VR.
export function createEnvironment(scene) {
  let seed = C.seed;
  const random = () => {
    seed = (seed * C.random.multiplier + C.random.increment) >>> 0;
    return seed / C.random.modulus;
  };
  const material = (color) =>
    new THREE.MeshPhongMaterial({ color, flatShading: true, shininess: 0 });
  const grass = material(C.grass);
  const sand = material(C.sand);
  const wood = C.wood.map(material);
  const rockMaterials = C.rocks.map(material);

  // Sol visible a la derecha, en la misma dirección que la luz principal.
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(C.sun.radius, 24, 16),
    new THREE.MeshBasicMaterial({ color: C.sun.color, fog: false }),
  );
  sun.position.copy(SUN_POSITION);
  scene.add(sun);
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = glowCanvas.height = C.sun.textureSize;
  const glowContext = glowCanvas.getContext("2d");
  const halfTexture = C.sun.textureSize / 2;
  const glow = glowContext.createRadialGradient(
    halfTexture,
    halfTexture,
    C.sun.glowInner,
    halfTexture,
    halfTexture,
    halfTexture,
  );
  for (const [offset, color] of C.sun.stops) glow.addColorStop(offset, color);
  glowContext.fillStyle = glow;
  glowContext.fillRect(0, 0, C.sun.textureSize, C.sun.textureSize);
  const sunGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(glowCanvas),
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  sunGlow.position.copy(SUN_POSITION);
  sunGlow.scale.set(C.sun.glowSize, C.sun.glowSize, 1);
  scene.add(sunGlow);

  // El terreno tiene un hueco real: no hay un plano de hierba encima del agua.
  const terrainShape = new THREE.Shape();
  terrainShape.moveTo(-C.terrainExtent, -C.terrainExtent);
  terrainShape.lineTo(C.terrainExtent, -C.terrainExtent);
  terrainShape.lineTo(C.terrainExtent, C.terrainExtent);
  terrainShape.lineTo(-C.terrainExtent, C.terrainExtent);
  terrainShape.closePath();
  const hole = new THREE.Path();
  hole.absellipse(
    LAKE.centerX,
    -LAKE.centerZ,
    LAKE.radiusX * C.shore.holeScale,
    LAKE.radiusZ * C.shore.holeScale,
    0,
    Math.PI * 2,
    true,
  );
  terrainShape.holes.push(hole);
  const terrain = new THREE.Mesh(new THREE.ShapeGeometry(terrainShape, 80), grass);
  terrain.rotation.x = -Math.PI / 2;
  scene.add(terrain);

  // Orilla inclinada de arena entre el césped y el nivel del agua.
  const shorePositions = [],
    shoreIndices = [];
  const shoreSegments = C.shore.segments;
  for (let i = 0; i <= shoreSegments; i++) {
    const angle = (i / shoreSegments) * Math.PI * 2;
    for (const [radius, y] of [
      [C.shore.innerScale, LAKE.waterY - C.shore.innerDrop],
      [C.shore.outerScale, C.shore.outerY],
    ]) {
      shorePositions.push(
        LAKE.centerX + Math.cos(angle) * LAKE.radiusX * radius,
        y,
        LAKE.centerZ + Math.sin(angle) * LAKE.radiusZ * radius,
      );
    }
    if (i < shoreSegments) {
      const a = i * 2;
      shoreIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const shoreGeometry = new THREE.BufferGeometry();
  shoreGeometry.setAttribute("position", new THREE.Float32BufferAttribute(shorePositions, 3));
  shoreGeometry.setIndex(shoreIndices);
  shoreGeometry.computeVertexNormals();
  sand.side = THREE.DoubleSide;
  scene.add(new THREE.Mesh(shoreGeometry, sand));

  const w = C.water;
  const glsl = (value) => Number(value).toFixed(6);
  const waterMaterial = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      lakeCenter: { value: new THREE.Vector2(LAKE.centerX, LAKE.centerZ) },
      lakeRadius: { value: new THREE.Vector2(LAKE.radiusX, LAKE.radiusZ) },
    },
    vertexShader: `
      varying vec3 worldPosition;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        worldPosition = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform vec2 lakeCenter;
      uniform vec2 lakeRadius;
      varying vec3 worldPosition;
      void main() {
        vec2 p = worldPosition.xz;
        float distanceToCenter = length((p - lakeCenter) / lakeRadius);
        vec3 deepWater = vec3(${w.deep.map(glsl).join(",")});
        vec3 shallowWater = vec3(${w.shallow.map(glsl).join(",")});
        vec3 color = mix(deepWater, shallowWater, smoothstep(${glsl(w.edgeStart)}, 1.0, distanceToCenter));
        vec3 viewDirection = normalize(cameraPosition - worldPosition);
        float reflection = pow(1.0 - max(viewDirection.y, 0.0), ${glsl(w.reflectionPower)});
        color = mix(color, vec3(${w.reflection.map(glsl).join(",")}), reflection * ${glsl(w.reflectionStrength)});
        float wave = sin(p.y * ${glsl(w.zFrequency)} + sin(p.x * ${glsl(w.xFrequency)} + time * ${glsl(w.bendSpeed)}) * ${glsl(w.bendSize)} + time * ${glsl(w.speed)});
        float glint = pow(max(wave, 0.0), ${glsl(w.glintPower)});
        float brokenLine = smoothstep(${glsl(w.glintStart)}, ${glsl(w.glintEnd)}, sin(p.x * ${glsl(w.glintX)} + p.y * ${glsl(w.glintZ)}));
        color += vec3(${w.glintColor.map(glsl).join(",")}) * glint * brokenLine;
        color += sin(p.x * ${glsl(w.variationX)} + p.y * ${glsl(w.variationZ)} + time * ${glsl(w.variationSpeed)}) * ${glsl(w.variationSize)};
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, C.shore.segments), waterMaterial);
  water.rotation.x = -Math.PI / 2;
  water.scale.set(LAKE.radiusX, LAKE.radiusZ, 1);
  water.position.set(LAKE.centerX, LAKE.waterY, LAKE.centerZ);
  scene.add(water);

  // Muelle en la orilla del jugador, inspirado en la referencia.
  const plankGeometry = new THREE.BoxGeometry(DOCK.width, DOCK.plankThickness, DOCK.plankDepth);
  for (let i = 0; i < DOCK.plankCount; i++) {
    const plank = new THREE.Mesh(plankGeometry, wood[i % wood.length]);
    plank.position.set(0, DOCK.plankY, DOCK.startZ - i * DOCK.plankSpacing);
    scene.add(plank);
  }
  const postGeometry = new THREE.BoxGeometry(DOCK.postWidth, DOCK.postHeight, DOCK.postWidth);
  for (const x of [-DOCK.width / 2, DOCK.width / 2]) {
    for (const z of DOCK.postZ) {
      const post = new THREE.Mesh(postGeometry, wood[0]);
      post.position.set(x, DOCK.postY, z);
      scene.add(post);
    }
  }

  // Pinos agrupados en instancias para reducir el número de llamadas de dibujo.
  const trees = [];
  const t = C.trees;
  for (let i = 0; i < t.count; i++) {
    const angle = (i / t.count) * Math.PI * 2 + random() * t.jitter;
    const radius = t.minRadius + random() * t.radiusSpread;
    const x = LAKE.centerX + Math.cos(angle) * LAKE.radiusX * radius;
    const z = LAKE.centerZ + Math.sin(angle) * LAKE.radiusZ * radius;
    // Despejamos el muelle y la silueta de la máquina.
    if (Math.abs(x) < t.dockClearX && z > t.dockClearZ) continue;
    if (x > t.clearX && z > t.clearMinZ && z < t.clearMaxZ) continue;
    trees.push({ x, z, scale: t.minScale + random() * t.scaleSpread });
  }
  const dummy = new THREE.Object3D();
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(...t.trunk),
    material(t.trunkColor),
    trees.length,
  );
  const foliage = t.foliage.map(
    (color) =>
      new THREE.InstancedMesh(new THREE.ConeGeometry(...t.cone), material(color), trees.length),
  );
  trees.forEach((tree, i) => {
    dummy.position.set(tree.x, tree.scale, tree.z);
    dummy.scale.setScalar(tree.scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    foliage.forEach((mesh, level) => {
      dummy.position.y = (t.foliageY + level * t.foliageStep) * tree.scale;
      dummy.scale.setScalar(tree.scale * (1 - level * t.foliageShrink));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
  });
  scene.add(trunks, ...foliage);

  const rockGeometry = new THREE.IcosahedronGeometry(1, 0);
  const stones = C.stones;
  for (let i = 0; i < stones.count; i++) {
    const angle = (i / stones.count) * Math.PI * 2;
    const size = stones.minSize + random() * stones.sizeSpread;
    const rock = new THREE.Mesh(rockGeometry, rockMaterials[i % rockMaterials.length]);
    rock.position.set(
      LAKE.centerX + Math.cos(angle) * LAKE.radiusX * stones.shoreScale,
      stones.y,
      LAKE.centerZ + Math.sin(angle) * LAKE.radiusZ * stones.shoreScale,
    );
    // Despejamos el primer plano para ver el muelle y la máquina lateral.
    if (Math.abs(rock.position.x) < stones.frontClearX && rock.position.z > stones.frontClearZ)
      continue;
    if (rock.position.x > stones.machineClearX && rock.position.z > stones.machineClearZ) continue;
    rock.scale.set(size * stones.widthScale, size * stones.heightScale, size);
    rock.rotation.set(random(), random() * Math.PI, random() * stones.tilt);
    scene.add(rock);
  }

  // Lomas y montañas facetadas en el fondo del lago.
  const hillGeometry = new THREE.IcosahedronGeometry(1, 1);
  const h = C.hills;
  for (let i = 0; i < h.count; i++) {
    const hill = new THREE.Mesh(hillGeometry, material(h.colors[i % h.colors.length]));
    hill.position.set(h.startX + i * h.stepX, h.y, h.z - random() * h.zSpread);
    hill.scale.set(
      h.minWidth + random() * h.widthSpread,
      h.minHeight + random() * h.heightSpread,
      h.depth,
    );
    scene.add(hill);
  }
  const m = C.mountains;
  for (let i = 0; i < m.count; i++) {
    const mountain = new THREE.Mesh(
      new THREE.ConeGeometry(1, 1, 5),
      material(m.colors[i % m.colors.length]),
    );
    const height = m.minHeight + random() * m.heightSpread;
    mountain.position.set(m.startX + i * m.stepX, height / 2 + m.baseY, m.z - random() * m.zSpread);
    mountain.scale.set(m.minWidth + random() * m.widthSpread, height, m.depth);
    mountain.rotation.y = random();
    scene.add(mountain);
  }

  const c = C.clouds;
  const cloudMaterial = new THREE.MeshBasicMaterial({ color: c.color });
  const cloudGeometry = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < c.count; i++) {
    for (let j = 0; j < c.pieces; j++) {
      const cloud = new THREE.Mesh(cloudGeometry, cloudMaterial);
      cloud.position.set(
        c.startX + i * c.stepX + j * c.pieceX,
        c.y + Math.sin(i * c.yFrequency) * c.yRange + Math.sin(j) * c.pieceY,
        c.z - (i % c.depthBands) * c.depthStep,
      );
      cloud.scale.set(c.width, c.height + random() * c.heightSpread, c.depth);
      scene.add(cloud);
    }
  }

  // Juncos en la orilla, sin invadir el recorrido del plato.
  const r = C.reeds;
  const reedMaterial = material(r.color);
  const reedGeometry = new THREE.ConeGeometry(...r.geometry);
  for (const patch of r.patches) {
    for (let i = 0; i < r.count; i++) {
      const reed = new THREE.Mesh(reedGeometry, reedMaterial);
      reed.position.set(patch[0] + random() * r.width, r.y, patch[1] + random() * r.depth);
      reed.rotation.z = (random() - 0.5) * r.tilt;
      scene.add(reed);
    }
  }

  const splashGroup = new THREE.Group();
  splashGroup.visible = false;
  scene.add(splashGroup);
  const s = C.splash;
  const rippleGeometry = new THREE.RingGeometry(s.ringInner, 1, 48);
  const ripples = Array.from({ length: s.rings }, () => {
    const ripple = new THREE.Mesh(
      rippleGeometry,
      new THREE.MeshBasicMaterial({
        color: s.ringColor,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    ripple.rotation.x = -Math.PI / 2;
    splashGroup.add(ripple);
    return ripple;
  });
  const drops = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(s.dropRadius, 0),
    material(s.dropColor),
    s.dropCount,
  );
  splashGroup.add(drops);
  let splashAge = Infinity;

  function splash(position) {
    if (!isInsideLake(position.x, position.z)) return;
    splashGroup.position.set(position.x, LAKE.waterY + s.yOffset, position.z);
    splashAge = 0;
    splashGroup.visible = true;
    updateSplash();
  }

  function updateSplash() {
    const progress = splashAge / s.lifetime;
    if (progress >= 1) {
      splashGroup.visible = false;
      return;
    }
    ripples.forEach((ripple, i) => {
      ripple.scale.setScalar(s.ringStart + splashAge * (s.ringSpeed + i * s.ringStep));
      ripple.material.opacity = (1 - progress) * (s.opacity - i * s.opacityStep);
    });
    drops.visible = splashAge < s.dropLifetime;
    for (let i = 0; i < s.dropCount; i++) {
      const angle = (i / s.dropCount) * Math.PI * 2;
      const speed = s.dropSpeed + (i % s.dropSpeedBands) * s.dropSpeedStep;
      dummy.position.set(
        Math.cos(angle) * splashAge * speed,
        Math.max(0, s.dropUpSpeed * splashAge - (FLIGHT.gravity / 2) * splashAge ** 2),
        Math.sin(angle) * splashAge * speed,
      );
      dummy.scale.setScalar(Math.max(0, 1 - splashAge / s.dropLifetime));
      dummy.updateMatrix();
      drops.setMatrixAt(i, dummy.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
  }

  return {
    splash,
    update(delta) {
      waterMaterial.uniforms.time.value += delta;
      if (splashGroup.visible) {
        splashAge += delta;
        updateSplash();
      }
    },
  };
}
