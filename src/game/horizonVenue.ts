import * as THREE from 'three';
import { buildSkyShow } from './horizonSkyShow';
import { FINISH_S, START_S, TRACK_TOTAL_LENGTH, roadToWorld } from './trackMath';

/** Pairs of cable-stayed pylons carry the deck above the city. Each batch shares one material. */
export function buildHorizonVenue(group: THREE.Group, year: number, sites: THREE.Vector3[], clock: THREE.IUniform<number>) {
  const beams: THREE.Matrix4[] = [];
  const strips: THREE.Matrix4[] = [];
  const cables: THREE.Matrix4[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();
  function beam(batch: THREE.Matrix4[], a: THREE.Vector3, b: THREE.Vector3, width: number) {
    dummy.position.copy(a).lerp(b, .5);
    dummy.scale.set(width, a.distanceTo(b), width);
    dummy.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    dummy.updateMatrix();
    batch.push(dummy.matrix.clone());
  }
  const point = (s: number, offset: number, height: number) =>
    new THREE.Vector3().copy(roadToWorld(s, offset, height));
  for (let s = 85; s < TRACK_TOTAL_LENGTH; s += 144) {
    beam(beams, point(s, -12, -2), point(s, 12, -2), 2.6);
    for (const side of [-1, 1]) {
      const base = point(s, side * 11, -2);
      const crown = base.clone().add(new THREE.Vector3(0, 31, 0));
      beam(beams, new THREE.Vector3(base.x, -64, base.z), crown, 1.65);
      beam(strips, crown, crown.clone().add(new THREE.Vector3(0, 1.25, 0)), 1.72);
      for (const distance of [-54, -35, -16, 16, 35, 54]) {
        const anchor = point(s + distance, side * 8.42, -.55);
        const top = crown.clone();
        top.y -= (54 - Math.abs(distance)) * .32;
        beam(cables, top, anchor, .085);
      }
    }
  }
  // Rooftop firing decks below the flight path. Shells ascend vertically from these coordinates.
  for (const site of sites) {
    const roof = site.clone();
    roof.y -= 112;
    beam(beams, new THREE.Vector3(roof.x, -62, roof.z), roof, 17);
    beam(strips, roof, roof.clone().add(up), 17.3);
  }
  const box = new THREE.BoxGeometry();
  function batch(parts: THREE.Matrix4[], material: THREE.Material) {
    const mesh = new THREE.InstancedMesh(box, material, parts.length);
    parts.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    group.add(mesh);
  }
  batch(beams, new THREE.MeshStandardMaterial({ color: 0x47557a, metalness: .36, roughness: .57 }));
  batch(cables, new THREE.MeshStandardMaterial({ color: 0xa4b5cb, metalness: .65, roughness: .36 }));
  batch(strips, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.12, .24) }));

  const updateSky = buildSkyShow(group, year, clock);

  // Gold and blue foil falls beside the rails at both spectator gates.
  const foil = new THREE.InstancedBufferGeometry();
  foil.setIndex([0, 1, 2, 0, 2, 3]);
  foil.setAttribute('position', new THREE.Float32BufferAttribute([
    -.053, -.028, 0, .053, -.028, 0, .053, .028, 0, -.053, .028, 0,
  ], 3));
  const origins: number[] = [];
  for (let i = 0; i < 640; i++) {
    const s = (i < 320 ? START_S + 35 : FINISH_S - 32) + (i * 17 % 51) * .62;
    const p = point(s, (i % 2 ? 1 : -1) * (6.8 + i * 13 % 31 * .1), 0);
    origins.push(p.x, p.y, p.z, i * .618);
  }
  foil.setAttribute('origin', new THREE.InstancedBufferAttribute(new Float32Array(origins), 4));
  foil.instanceCount = origins.length / 4;
  const confetti = new THREE.Mesh(foil, new THREE.ShaderMaterial({
    uniforms: { clock },
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec4 origin;
      uniform float clock;
      varying float glint;
      varying vec3 tint;
      void main() {
        float t = clock + origin.w;
        float phase = fract(t * .24);
        vec3 p = origin.xyz + vec3(sin(t*3.)*.84, 8.*(1.-phase), cos(t)*1.2);
        glint = abs(cos(t*7.));
        tint = mix(vec3(1.,.59,.14),vec3(.29,.82,1.),step(.68,fract(origin.w)));
        p += vec3(position.x*cos(t*7.), position.y, position.x*sin(t*7.));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying float glint;
      varying vec3 tint;
      void main() {
        gl_FragColor = vec4(tint * (.55+glint*3.), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  confetti.frustumCulled = false;
  group.add(confetti);
  const flash = new THREE.PointLight(0xffbf72, 0, 220, 2);
  group.add(flash);
  return { flash, confetti, updateSky };
}
