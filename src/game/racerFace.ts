import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Facial surface in helmet space. Forward is -Z. */
export function buildRacerFace(softFeatures: boolean, skin: THREE.Color, eyesOnly = false): THREE.BufferGeometry {
  // Height, half-width, depth radius, forward offset and nose relief.
  const jaw = softFeatures ? 0.9 : 1;
  const profile = [
    [-0.206, 0, 0, 0.126, 0],
    [-0.196, 0.072 * jaw, 0.087, 0.113, 0],
    [-0.165, 0.128 * jaw, 0.143, 0.077, 0],
    [-0.122, 0.155 * jaw, 0.168, 0.061, 0],
    [-0.091, 0.172, 0.181, 0.048, 0.003],
    [-0.077, 0.18, 0.186, 0.045, 0.029],
    [-0.063, 0.186, 0.19, 0.042, 0.034],
    [-0.043, 0.192, 0.194, 0.037, 0.018],
    [-0.012, 0.197, 0.196, 0.03, 0.009],
    [0.036, 0.2, 0.204, 0.027, 0],
    [0.095, 0.202, 0.207, 0.022, 0],
    [0.155, 0.177, 0.177, 0.014, 0],
    [0.213, 0, 0, 0, 0],
  ];
  const rings = eyesOnly ? profile.slice(4, -1) : profile;
  const face = new THREE.LatheGeometry(
    rings.map(([y, width]) => new THREE.Vector2(width, y)),
    eyesOnly ? 20 : 48,
    eyesOnly ? Math.PI / 2 : 0,
    eyesOnly ? Math.PI : 2 * Math.PI,
  );
  const vertices = face.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const [, width, depth, offset, nose] = rings[i % rings.length];
    const x = vertices.getX(i);
    const relief = vertices.getZ(i) < 0 ? nose * Math.exp(-((x / 0.033) ** 2)) : 0;
    vertices.setZ(i, vertices.getZ(i) * depth / (width || 1) - offset - relief * (eyesOnly ? 0.28 : 1));
  }
  face.computeVertexNormals();

  // Batch the skin, eyes and expression into one draw per rider.
  const parts: THREE.BufferGeometry[] = [];
  function tint(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  tint(face, skin);
  const ink = 0x221819;
  const white = 0xfff6e9;
  for (const side of [-1, 1]) {
    const eye = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => {
      tint(new THREE.SphereGeometry(1, w < 0.01 ? 6 : 10, w < 0.01 ? 4 : 6).scale(w, h, d)
        .rotateY(-side * 0.36).translate(side * x, y, z), color);
    };
    const height = softFeatures ? 0.029 : 0.025;
    eye(0.071, -0.01, -0.206, 0.046, height, 0.018, white);
    eye(0.069, -0.011, -0.221, 0.021, height * 0.87, 0.009, softFeatures ? 0x28554b : 0x673c20);
    eye(0.069, -0.011, -0.228, 0.013, 0.016, 0.006, ink);
    eye(0.063, -0.003, -0.234, 0.005, 0.005, 0.003, white);
    const brow = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.035, 0.026, -0.228),
      new THREE.Vector3(side * 0.081, softFeatures ? 0.045 : 0.039, -0.215),
      new THREE.Vector3(side * 0.119, 0.031, -0.187),
    ]);
    tint(new THREE.TubeGeometry(brow, 8, softFeatures ? 0.007 : 0.01, 6), ink);
  }
  if (!eyesOnly) {
    const smile = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.052, -0.113, softFeatures ? -0.218 : -0.22),
      new THREE.Vector3(0, -0.128, -0.229),
      new THREE.Vector3(0.052, softFeatures ? -0.113 : -0.105, softFeatures ? -0.218 : -0.22),
    ]);
    tint(new THREE.TubeGeometry(smile, 12, 0.006, 6), 0x592b27);
  }
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}
