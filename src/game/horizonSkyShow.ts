import * as THREE from 'three';
import { FINISH_S, START_S, roadToWorld } from './trackMath';

// Gold points gather into a legible formation, then shed sparks at the edges.
// Each sign is built once and culled outside its approach.
export function buildSkyShow(group: THREE.Group, year: number, clock: THREE.IUniform<number>) {
  const canvas = document.createElement('canvas');
  canvas.width = 224;
  canvas.height = 72;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const material = new THREE.ShaderMaterial({
    uniforms: { clock },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float clock;
      attribute vec3 seed;
      varying vec3 light;
      void main() {
        float t = mod(max(0., clock), 8.);
        float form = max(seed.z, smoothstep(.0, .86, t - seed.x * .32));
        float release = (1.-seed.z) * smoothstep(6.1, 8., t - seed.x * .4);
        vec3 p = position;
        p.xy = mix(vec2(38.*sign(position.x), -35.), p.xy, form);
        p.x += (seed.x - .5) * (1.-form) * 24.;
        p.y += 16.*sin(form*3.14159);
        p.xy += vec2((seed.x-.5)*48., -22.-30.*seed.x)*release;
        vec4 view = modelViewMatrix * vec4(p,1.);
        float depth = max(1., -view.z);
        float fade = smoothstep(85.,185.,depth) * (1.-smoothstep(420.,610.,depth));
        float sweep = exp(-abs(position.x + 106. - 66.*mod(t,4.))*.09);
        vec3 tint = mix(vec3(4.,1.72,.34), vec3(1.1,2.6,4.), seed.y);
        light = (tint + sweep * 2.) * (.75 + .25*sin(5.*clock + seed.x*30.));
        light *= fade * smoothstep(.02,.48,form) * (1.-smoothstep(.05,.86,release));
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(920./depth,1.6,7.);
      }`,
    fragmentShader: `
      varying vec3 light;
      void main() {
        float r = length(gl_PointCoord - .5);
        gl_FragColor = vec4(light, 1.-smoothstep(.12,.5,r));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  function formation(s: number, wish: string, headline: string, finale = false) {
    ctx.clearRect(0, 0, 224, 72);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = '900 22px sans-serif';
    ctx.fillText(wish, 112, 20, 218);
    ctx.font = '900 54px sans-serif';
    ctx.fillText(headline, 112, 67, 218);
    const mask = ctx.getImageData(0, 0, 224, 72).data;
    const points: number[] = [], seeds: number[] = [];
    for (let y = 0; y < 72; y++) {
      for (let x = 0; x < 224; x++) {
        if (mask[(y * 224 + x) * 4 + 3] < 128) continue;
        points.push((x - 112) * .78, (36 - y) * .78, 0);
        seeds.push(((x * 73 + y * 37) % 127) / 127, y < 23 ? 1 : 0, finale ? 1 : 0);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 3));
    const sign = new THREE.Points(geo, material);
    const approach = roadToWorld(s - (finale ? 90 : 310), 0, 0);
    sign.position.copy(roadToWorld(s, 0, 62));
    if (finale) sign.position.z -= 265;
    sign.rotation.y = Math.atan2(approach.x - sign.position.x, approach.z - sign.position.z);
    group.add(sign);
    return { sign, front: new THREE.Vector3(0, 0, 1).applyQuaternion(sign.quaternion) };
  }

  const shows = [
    formation(START_S + 310, 'HAPPY NEW YEAR', String(year)),
    formation(1470, 'WISHING YOU', 'JOY'),
    formation(2680, 'HERE’S TO', 'PEACE'),
    formation(3820, 'GOOD LUCK IN', String(year)),
    formation(FINISH_S, 'HAPPY NEW YEAR', String(year), true),
  ];
  const delta = new THREE.Vector3();
  return (eye: THREE.Vector3) => {
    for (const { sign, front } of shows) {
      delta.subVectors(eye, sign.position);
      sign.visible = delta.lengthSq() < 620 * 620 && delta.dot(front) > 80;
    }
  };
}
