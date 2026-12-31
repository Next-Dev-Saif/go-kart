import * as THREE from 'three';

type Own = <T extends { dispose(): void }>(resource: T) => T;

/** Fit the shoulder belts to the shirt's bind surface once, in rider-local metres. */
export function crewHarness(shirt: THREE.BufferGeometry, hips: THREE.Vector3, scale: number, own: Own) {
  const rig = new THREE.Group();
  const webbing = own(new THREE.MeshStandardMaterial({
    color: 0x242834, roughness: .82, side: THREE.DoubleSide,
  }));
  const buckle = own(new THREE.MeshStandardMaterial({ color: 0x626977, metalness: .86, roughness: .34 }));
  const fabric = new THREE.Mesh(shirt, webbing);
  const ray = new THREE.Raycaster();
  ray.ray.direction.set(0, 0, -1);
  const hits: THREE.Intersection[] = [];
  const point = new THREE.Vector3();
  function depth(x: number, y: number, fallback: number) {
    ray.ray.origin.set(hips.x - x / scale, hips.y + y / scale, hips.z + .32 / scale);
    hits.length = 0;
    ray.intersectObject(fabric, false, hits);
    return hits.length ? (hits[0].point.z - hips.z) * scale : fallback;
  }
  const waist = depth(0, .085, .12) + .016;
  const adjuster = own(new THREE.BoxGeometry(.061, .021, .014));
  for (const sign of [-1, 1]) {
    const path = [new THREE.Vector3(sign * .17, .062, .025), new THREE.Vector3(0, .085, -waist)];
    let z = waist;
    for (let step = 1; step <= 14; step++) {
      const y = .085 + step * .024;
      const x = sign * THREE.MathUtils.lerp(.026, .102, Math.min(1, step / 9));
      z = Math.max(depth(x - .019, y, z), depth(x + .019, y, z), depth(x, y, z));
      path.push(new THREE.Vector3(x, y, -z - .008));
    }
    path.push(new THREE.Vector3(sign * .102, .455, -.069),
      new THREE.Vector3(sign * .105, .469, .02), new THREE.Vector3(sign * .11, .38, .105));
    const coords = [];
    const indices = [];
    const curve = new THREE.CatmullRomCurve3(path);
    for (let i = 0; i <= 48; i++) {
      const t = i / 48;
      curve.getPoint(t, point);
      const tangent = curve.getTangent(t);
      const edge = new THREE.Vector3(tangent.y, -tangent.x, 0);
      if (i === 0) edge.set(0, 1, 0);
      if (i >= 43) edge.set(1, 0, 0);
      edge.normalize().multiplyScalar(.024);
      coords.push(point.x - edge.x, point.y - edge.y, point.z, point.x + edge.x, point.y + edge.y, point.z);
      const v = i * 2;
      if (i) indices.push(v - 2, v - 1, v, v - 1, v + 1, v);
    }
    const belt = own(new THREE.BufferGeometry());
    belt.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
    belt.setIndex(indices);
    belt.computeVertexNormals();
    rig.add(new THREE.Mesh(belt, webbing));
    const slider = new THREE.Mesh(adjuster, buckle);
    slider.position.copy(path[10]);
    slider.position.z -= .006;
    rig.add(slider);
  }
  const lock = new THREE.Mesh(own(new THREE.CylinderGeometry(.039, .039, .024, 20)), buckle);
  lock.rotation.x = Math.PI / 2;
  lock.position.set(0, .085, -waist);
  const release = new THREE.Mesh(own(new THREE.BoxGeometry(.055, .021, .013)),
    own(new THREE.MeshStandardMaterial({ color: 0xa82015, roughness: .39 })));
  release.position.set(0, .085, -waist - .016);
  rig.add(lock, release);
  return rig;
}
