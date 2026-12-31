import * as THREE from 'three';

// One repeating, mipmapped turbulence field shared across all rigs and nozzle styles.
function flowTexture() {
  const pixels = new Uint8Array(128 * 128);
  let seed = 901;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  const map = new THREE.DataTexture(pixels, 128, 128, THREE.RedFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
const flow = flowTexture();

// Two intersecting ribbons and an end-on glow in one draw, rooted at local y=0.
export function jetGeometry(index: number) {
  const geo = new THREE.BufferGeometry();
  const positions: number[] = [], coords: number[] = [], indices: number[] = [];
  for (let face = 0; face < 3; face++) {
    const start = positions.length / 3;
    for (const t of [0, 1]) {
      for (const x of [-1, 1]) {
        if (face === 0) positions.push(x, t, 0);
        if (face === 1) positions.push(0, t, x);
        if (face === 2) positions.push(x, 0, t * 2 - 1);
        coords.push(x, face === 2 ? -2 + t : t);
      }
    }
    indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(coords, 2));
  geo.setAttribute('delay', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3).fill(index * .317), 1));
  geo.setIndex(indices);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
  return geo;
}

export function jetMaterial(hover: boolean) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      flow: { value: flow }, clock: { value: 0 }, thrust: { value: 0 },
      liftJet: { value: hover ? 1 : 0 },
    },
    vertexShader: `
      attribute float delay;
      uniform float clock, thrust, liftJet;
      varying vec2 coord;
      varying float phase;
      void main() {
        coord = uv;
        phase = clock + delay;
        vec3 p = position;
        p.y *= 0.96 + 0.06 * sin(phase * 27.0) + 0.04 * sin(phase * 43.0) + thrust * 0.16;
        // Hover jets face down after rotation, so local -Z points aft.
        p.z -= liftJet * thrust * position.y * 1.35;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D flow;
      uniform float thrust, liftJet;
      varying vec2 coord;
      varying float phase;
      void main() {
        vec3 fringe = mix(vec3(1.0, 0.105, 0.012), vec3(0.085, 0.19, 1.0), liftJet);
        vec3 gas = mix(vec3(1.0, 0.46, 0.055), vec3(0.025, 0.76, 1.0), liftJet);
        vec3 hot = vec3(0.78, 0.96, 1.0);
        vec3 light;
        if (coord.y < 0.0) {
          float r = length(vec2(coord.x, 2.0 * coord.y + 3.0));
          float rim = 1.0 - smoothstep(0.0, 0.075, abs(r - 0.42));
          light = hot * exp(-14.0*r*r) + gas * (0.4 * exp(-4.0*r*r) + 0.45 * rim);
          light *= 1.0 - smoothstep(0.72, 1.0, r);
        } else {
          float t = coord.y;
          vec2 st = vec2(coord.x * 0.035 + phase * 0.007, t * 0.09 - phase * 0.23);
          float eddy = texture2D(flow, st).r - 0.5;
          float grain = texture2D(flow, st * vec2(4.3, 2.7)).r - 0.5;
          float waves = sin(32.0*t - 2.0*phase + eddy) * (1.0-t);
          float x = abs(coord.x + t * (0.34 * eddy + 0.12 * grain));
          float width = mix(0.43, 0.09, t) + 0.07 * waves + 0.22 * eddy * t;
          float d = x / max(width, 0.055);
          float fade = (1.0 - smoothstep(0.18, 1.0, t + t * (0.28*eddy + 0.18*grain)))
                     * (1.0 - smoothstep(0.75, 1.0, abs(coord.x))) * (1.0 - t*t);
          float core = exp(-5.0*d*d) * (1.0 - smoothstep(0.02, 0.67, t));
          vec3 flame = mix(vec3(0.12, 0.46, 1.0), gas, smoothstep(0.0, 0.28, t));
          light = fringe * exp(-0.65*d*d) * 0.34 + flame * exp(-2.0*d*d) * (0.68 + grain*0.42);
          light = (light + hot * core * (1.2 + 0.36*waves)) * fade;
        }
        gl_FragColor = vec4(light * (0.8 + 0.25 * thrust), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  material.forceSinglePass = true;
  return material;
}

export type JetMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

export function updateJets(jets: JetMesh[], active: boolean, time: number, thrust: number) {
  for (const jet of jets) jet.visible = active;
  if (!active || !jets.length) return;
  const uniforms = jets[0].material.uniforms;
  uniforms.clock.value = time;
  uniforms.thrust.value = THREE.MathUtils.clamp(thrust, 0, 1);
}
