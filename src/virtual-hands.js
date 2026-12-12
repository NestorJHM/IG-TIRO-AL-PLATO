import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { VIRTUAL_HANDS as C } from "./config.js";

const templates = new Map();
const skinMaterial = new THREE.MeshPhongMaterial({
  vertexColors: true,
  shininess: C.shininess,
});

function makeHand(side, role) {
  const sign = side === "left" ? -1 : 1;
  const geometries = [];
  const sphere = new THREE.SphereGeometry(1, C.sphereSegments, C.sphereRings);
  const up = new THREE.Vector3(0, 1, 0);
  const point = (values) => new THREE.Vector3(values[0] * sign, values[1], values[2]);
  function add(geometry, color) {
    geometries.push({ geometry, color: new THREE.Color(color) });
  }
  function ellipsoid(position, scale, color) {
    const geometry = sphere.clone();
    geometry.scale(...scale);
    geometry.translate(position.x, position.y, position.z);
    add(geometry, color);
  }
  function segment(start, end, radiusStart, radiusEnd, color) {
    const direction = end.clone().sub(start);
    const geometry = new THREE.CylinderGeometry(
      radiusEnd,
      radiusStart,
      direction.length(),
      C.cylinderSegments,
    );
    geometry.applyMatrix4(
      new THREE.Matrix4().compose(
        start.clone().add(end).multiplyScalar(0.5),
        new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    add(geometry, color);
  }
  function digit(points, radius) {
    points.forEach((p, index) => {
      const size = radius * (1 - index * C.fingerTaper);
      if (index)
        segment(points[index - 1], p, radius * (1 - (index - 1) * C.fingerTaper), size, C.skin);
      ellipsoid(p, [size, size, size], index === 1 ? C.knuckle : C.skin);
    });
  }
  ellipsoid(point(C.palmCenter), C.palmScale, C.skin);
  C.fingerZ.forEach((z, index) => {
    const points =
      role === "stock" && index === 0
        ? C.indexPath.map(point)
        : C.fingerPath.map(([x, y]) => point([x, y * C.fingerLengths[index], z]));
    digit(points, C.fingerRadius);
  });
  const thumb = C.thumbPath.map(point);
  digit(thumb, C.thumbRadius);
  ellipsoid(
    thumb[thumb.length - 1].clone().add(new THREE.Vector3(0, C.nailScale[1], 0)),
    C.nailScale,
    C.nail,
  );
  const wrist = point(C.wrist),
    cuff = point(C.cuffStart);
  segment(point(C.palmCenter), wrist, C.wristRadius, C.wristRadius, C.skin);
  segment(wrist, cuff, C.wristRadius, C.cuffRadius, C.cuff);
  const armEnd = point(role === "stock" ? C.stockArmEnd : C.supportArmEnd);
  segment(cuff, armEnd, C.cuffRadius, C.armRadius, C.sleeve);
  sphere.dispose();

  // Una malla por mano y antebrazo, con colores por vértice.
  const positions = [],
    normals = [],
    colors = [];
  for (const { geometry, color } of geometries) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = flat.attributes.position,
      n = flat.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      colors.push(color.r, color.g, color.b);
    }
    if (flat !== geometry) flat.dispose();
    geometry.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  const group = new THREE.Group();
  group.name = `${role}-hand`;
  group.userData.handedness = side;
  group.userData.role = role;
  group.add(new THREE.Mesh(geometry, skinMaterial));
  return group;
}

export function createVirtualHands(handedness) {
  const build = (side, role) => {
    const key = `${side}:${role}`;
    if (!templates.has(key)) templates.set(key, makeHand(side, role));
    return templates.get(key).clone(true);
  };
  const stock = build(handedness, "stock");
  const support = build(handedness === "left" ? "right" : "left", "support");
  stock.position.set(...C.stockPosition);
  support.position.set(...C.supportPosition);
  if (handedness === "left") stock.position.x *= -1;
  return { stock, support };
}
