import * as THREE from 'three';
import type { FocusQualityTier } from './inFocusShader';
import type { ProceduralTexturePack } from './textures';
import { getTrackDistanceToCenterline, roadToWorld } from './trackMath';

type Own = <T extends { dispose(): void }>(value: T) => T;

// Local +Z points at the nearest stretch of trench. Keep the rim and channels
// in the same mesh so the molten surface cannot float above a bend in the rock.
function cone(radius: number, height: number, seed: number) {
  const vertices: number[] = [], coords: number[] = [], bed: number[] = [], indices: number[] = [];
  const slices = 128, steps = 42;
  for (let row = -2; row <= steps + 1; row++) {
    const t = THREE.MathUtils.clamp(row / steps, 0, 1);
    const r = row === -2 ? 0 : row === -1 ? 8 : 11 + (radius - 11) * t;
    const bend = Math.sin(t * Math.PI) * (.095 * Math.sin(t * 10 + seed) + .036 * Math.sin(t * 26));
    const fork = THREE.MathUtils.smoothstep(t, .24, .72);
    for (let i = 0; i <= slices; i++) {
      // Concentrate tessellation on the face seen from the road.
      const u = i * 2 / slices - 1;
      const a = u * (.94 + (Math.PI - .94) * u * u);
      const d = Math.min(
        Math.abs(a - bend) * r,
        Math.abs(a - bend - fork * (.36 + .045 * Math.sin(t * 14))) * r + 1.35,
        Math.abs(a - bend + .48 * THREE.MathUtils.smoothstep(t, .05, .52)) * r + .9,
        Math.abs(a + 1.32 - bend) * r + 1.25,
        Math.abs(a - 1.56 + bend) * r + 1.65,
      );
      const channel = row < 0 ? 0 : d;
      const rock = THREE.MathUtils.smoothstep(channel, 2.6, 8);
      const ridge = Math.sin(9 * a + seed + t * 3) + .55 * Math.cos(23 * a - t * 6)
        + .32 * Math.sin(43 * a + t * 27);
      const relief = rock * (1 - t) * (3.5 + ridge * 2.7);
      const radial = r + rock * ridge * Math.sin(t * Math.PI) * 3;
      const y = row < 0 ? -.65 : row > steps ? -height - 44
        : -height * (t + .055 * Math.sin(t * Math.PI)) + relief;
      vertices.push(radial * Math.sin(a), y, radial * Math.cos(a));
      coords.push(a, row / steps);
      bed.push(channel, seed);
      if (i && row > -2) {
        const n = vertices.length / 3 - 1, prev = n - slices - 1;
        indices.push(prev - 1, n - 1, n, prev - 1, n, prev);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(coords, 2));
  geo.setAttribute('bed', new THREE.Float32BufferAttribute(bed, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function flowMaterial(textures: ProceduralTexturePack, clock: THREE.IUniform<number>) {
  return new THREE.ShaderMaterial({
    uniforms: {
      clock, basalt: { value: textures.volcanoBasaltMap }, melt: { value: textures.volcanoLavaMap },
    },
    vertexShader: `
      attribute vec2 bed;
      varying vec4 river;
      varying vec3 rockPos;
      varying float sunlight;
      varying float viewDepth;
      void main() {
        river = vec4(uv, bed);
        rockPos = position;
        vec3 n = mat3(modelMatrix) * normal;
        sunlight = .34 + .66 * max(0., dot(n, normalize(vec3(.28,.16,-.94))));
        vec4 view = modelViewMatrix * vec4(position,1.);
        viewDepth = -view.z;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float clock;
      uniform sampler2D basalt, melt;
      varying vec4 river;
      varying vec3 rockPos;
      varying float sunlight;
      varying float viewDepth;
      void main() {
        float t = river.y;
        float time = clock + river.w;
        float surge = smoothstep(.4, 1., sin(time * 1.17 - t * 8.));
        vec2 rockUV = (rockPos.xz + rockPos.y * vec2(.36,.54)) * .064;
        vec3 stone = texture2D(basalt, rockUV).rgb;
        float across = river.x * (1.5 + 5. * max(t, 0.));
        vec2 stream = vec2(across, t * 5. - time * .56);
        float cracks = texture2D(melt, stream).r;
        float crust = texture2D(melt, stream * 1.73 + vec2(.12, time * .19)).r;
        float width = 3.35 + .7 * surge + .55 * sin(19.*t + river.w) + 1.4 * stone.r;
        float edge = river.z - width;
        float heat = clamp(.21 + cracks * .75 + crust * .38 + surge * .19 - river.z * .095, 0., 1.);
        vec3 lava = mix(vec3(.28,.008,.002), vec3(3.8,.32,.012), smoothstep(.08,.62,heat));
        lava = mix(lava, vec3(6.,2.5,.26), smoothstep(.62,1.,heat));
        vec3 rock = (stone + .036) * vec3(.77,.59,.55) * sunlight;
        rock += vec3(.62,.074,.006) * exp(-max(0.,edge) * .46) * (.66 + .34 * surge);
        float aa = clamp(fwidth(edge), .24, 1.4);
        vec3 color = mix(lava, rock, smoothstep(-aa, aa, edge));
        float haze = smoothstep(220., 990., viewDepth);
        gl_FragColor = vec4(mix(color, vec3(.116,.017,.006), haze), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// Interleave ash with incandescent ejecta so a shorter draw range keeps both.
function eruptionGeometry() {
  const particles: number[] = [];
  for (let i = 0; i < 256; i++) {
    particles.push((i * .618034) % 1, (i * .414214) % 1, i % 16 === 0 ? -1 : (i * .732051) % 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(particles, 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 32, 0), 86);
  return geometry;
}

function eruptionMaterial(smoke: THREE.Texture, clock: THREE.IUniform<number>, seed: number) {
  return new THREE.ShaderMaterial({
    uniforms: { smoke: { value: smoke }, clock, seed: { value: seed } },
    transparent: true, depthWrite: false,
    vertexShader: `
      uniform float clock, seed;
      varying vec4 tint;
      varying float ash;
      void main() {
        float time = clock + seed;
        float t = fract(time / 5.37 + position.x);
        float angle = position.y * 6.283185;
        vec2 dir = vec2(cos(angle), sin(angle));
        vec3 p;
        float diameter;
        ash = position.z < 0. ? 1. : 0.;
        if (ash > .5) {
          p = vec3(31.*t*t, 6. + t*72., 0.);
          p.xz += dir * (3.+9.*t);
          tint = vec4(mix(vec3(.81,.14,.022),vec3(.085,.062,.059),smoothstep(.0,.44,t)),
                      .52 * (1.-smoothstep(.44,1.,t)));
          diameter = 19. + t*42.;
        } else {
          // Sample pressure at launch so each droplet follows a fixed ballistic arc.
          float age = t * 5.37;
          float pressure = smoothstep(.36,1.,sin((time-age)*1.17));
          float velocity = 6. + 6.*position.z + 13.*pressure;
          p = vec3(0., velocity*age - 4.905*age*age, 0.);
          p.xz = dir * (2. + age * (1.4 + 4.*position.z));
          diameter = .48 + position.z * 1.28 + pressure * .76;
          tint = vec4(mix(vec3(7.,2.8,.25), vec3(1.45,.075,.002), smoothstep(.12,3.1,age)), 1.);
          if (p.y < -13.) tint.a = 0.;
        }
        vec4 view = modelViewMatrix * vec4(p,1.);
        tint.a *= 1.-smoothstep(430.,760.,-view.z);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(710. * diameter / max(1.,-view.z), 1.5, 164.);
      }`,
    fragmentShader: `
      uniform sampler2D smoke;
      varying vec4 tint;
      varying float ash;
      void main() {
        float mask = 1.-smoothstep(.16,.5,length(gl_PointCoord-.5));
        if (ash > .5) mask *= texture2D(smoke, gl_PointCoord).a;
        gl_FragColor = vec4(tint.rgb, tint.a * mask);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function installCaldera(root: THREE.Group, textures: ProceduralTexturePack, own: Own) {
  const clock = { value: 0 };
  const surface = own(flowMaterial(textures, clock));
  const particles = own(eruptionGeometry());
  const outlets: { vent: THREE.Points; position: THREE.Vector3; seed: number }[] = [];
  // Only the nearest spillway needs to illuminate the kart and guardrail.
  const bounce = own(new THREE.PointLight(0xff5315, 0, 34, 2));
  root.add(bounce);
  const summits = [
    [310, -1, 96], [735, 1, 113], [1220, -1, 92], [1690, 1, 118],
    [2210, -1, 107], [2710, 1, 99], [3200, -1, 112], [3680, 1, 106], [4190, -1, 98],
  ];
  summits.forEach(([s, side, height], index) => {
    const center = roadToWorld(s, side * (98 + index % 3 * 7));
    // At switchbacks the nearest lane can differ from the placement sample.
    const { sample, dist } = getTrackDistanceToCenterline(center.x, center.z);
    if (dist < 72) return;
    const dx = center.x - sample.pos.x, dz = center.z - sample.pos.z;
    const bank = Math.sign(dx * sample.right.x + dz * sample.right.z);
    const shore = roadToWorld(sample.s, bank * 14, -1.9);
    const seed = index * 2.37;
    const mountain = new THREE.Mesh(own(cone(dist - 14, height, seed)), surface);
    mountain.name = 'Caldera spillway';
    mountain.position.set(center.x, shore.y + height, center.z);
    mountain.rotation.y = Math.atan2(-dx, -dz);
    const vent = new THREE.Points(particles, own(eruptionMaterial(textures.smokePuffMap, clock, seed)));
    mountain.add(vent);
    const position = new THREE.Vector3().copy(shore);
    position.y += 5;
    outlets.push({ vent, position, seed });
    root.add(mountain);
  });

  return (time: number, reduced: boolean, quality: FocusQualityTier, eye: THREE.Vector3) => {
    clock.value = reduced ? 1 : time;
    textures.volcanoLavaMap.offset.set(clock.value * .025, -clock.value * .08);
    particles.setDrawRange(0, quality === 'low' ? 64 : quality === 'balanced' ? 160 : 256);
    let nearest = 65 * 65;
    bounce.intensity = 0;
    for (const { vent, position, seed } of outlets) {
      vent.visible = !reduced && eye.distanceToSquared(vent.parent!.position) < 760 * 760;
      if (quality === 'low') continue;
      const distanceSq = position.distanceToSquared(eye);
      if (distanceSq >= nearest) continue;
      nearest = distanceSq;
      const pulse = Math.sin((clock.value + seed) * 1.17 - 8);
      const fade = 1 - THREE.MathUtils.smoothstep(distanceSq, 24 * 24, 65 * 65);
      bounce.position.copy(position);
      bounce.intensity = (360 + 230 * THREE.MathUtils.smoothstep(pulse, .4, 1)) * fade;
    }
  };
}
