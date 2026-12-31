import * as THREE from 'three';
import { buildHorizonVenue } from './horizonVenue';
import type { MapId } from './maps';
import type { FocusQualityTier } from './inFocusShader';
import { FINISH_S, START_S, roadToWorld, sampleTrack } from './trackMath';

const shellTints = [0xffbd72, 0x83eaff, 0xffdb82, 0xff659d];
const colors: Record<MapId, number> = {
  pinecrest: 0xffc762, cyberpunk: 0x94eaff, volcano: 0xffde84,
  ice: 0xffb357, air: 0xff9d70, desert: 0xffc674, horizon: 0xffce71,
};

/** The skyline and window grid use one draw call, including their midnight change. */
function city(time: THREE.IUniform<number>) {
  const material = new THREE.ShaderMaterial({
    uniforms: { clock: time },
    vertexShader: `
      varying vec3 facade;
      void main(){
        vec4 p = instanceMatrix * vec4(position,1.);
        facade = p.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 facade;
      uniform float clock;
      void main(){
        vec2 grid = vec2(facade.x + facade.z, facade.y) * vec2(.29,.25);
        vec2 cell = fract(grid);
        float lit = fract(sin(dot(floor(grid), vec2(41.3,71.7))) * 4375.1);
        float windowMask = step(.3,cell.x)*step(.5,cell.y)*step(.58,lit);
        vec3 windows = mix(vec3(.19,.39,.82),vec3(2.,.94,.25),step(.79,lit));
        float midnight = smoothstep(-.05,1.5,clock);
        vec3 color = vec3(.019,.027,.081) + windowMask*windows*(.28+.72*midnight);
        float haze = smoothstep(350.,1700.,length(cameraPosition-facade));
        gl_FragColor = vec4(mix(color,vec3(.21,.13,.25),haze),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const towers = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, 420);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < towers.count; i++) {
    const height = 55 + (i * 73 % 171);
    const side = i % 2 ? 1 : -1;
    const end = i >= 320;
    dummy.position.set(end ? (i - 370) * 22 : side * (370 + i * 47 % 460),
      height / 2 - 55, end ? -4720 - i * 37 % 230 : -(i * 89 % 4500));
    dummy.scale.set(20 + i % 23, height, 24 + i % 19);
    dummy.updateMatrix();
    towers.setMatrixAt(i, dummy.matrix);
  }
  return towers;
}

// Pair the opening salute and fan out the last six shells around the year.
function launchDelay(index: number, night: boolean) {
  if (night && index < 4) return [0, .08, .86, .94][index];
  if (night && index >= 26) return Math.floor((index - 26) / 2) * 1.48 + (index % 2) * .09;
  return index * 1.67 % 4.8;
}

/** Absolute race time makes every burst seekable without replaying particle history. */
function fireworks(time: THREE.IUniform<number>, sites: THREE.Vector3[], night: boolean, delays: number[]) {
  const geometry = new THREE.BufferGeometry();
  const position = [];
  const trajectory = [];
  const trails = [];
  for (let j = 0; j < 112; j++) {
    for (let i = 0; i < 32; i++) {
      const p = sites[i];
      const y = 1 - 2 * ((j * 43 % 112) + .5) / 112;
      const r = Math.sqrt(1 - y * y);
      const ring = night && i % 4 === 1;
      const angle = j * 2.399963;
      const x = ring ? Math.cos(angle) : Math.cos(angle) * r;
      const vertical = ring ? Math.sin(angle) : y;
      const z = ring ? .14 * Math.cos(angle) : Math.sin(angle) * r;
      for (let tail = 0; tail < (night ? 4 : 1); tail++) {
        position.push(p.x, p.y, p.z);
        trajectory.push(x, vertical, z, i);
        trails.push(tail, delays[i]);
      }
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('timing', new THREE.Float32BufferAttribute(trails, 2));
  geometry.setAttribute('flight', new THREE.Float32BufferAttribute(trajectory, 4));
  const material = new THREE.ShaderMaterial({
    uniforms: { clock: time, night: { value: night } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float clock;
      attribute vec4 flight;
      attribute vec2 timing;
      uniform bool night;
      varying vec3 sparkle;
      void main(){
        float trail = timing.x;
        float age = mod(clock - timing.y, 4.8);
        float kind = mod(flight.w,4.);
        float lag = trail * (.017 + .036 * smoothstep(.0,1.5,age));
        float t = max(0.,age - lag);
        float drag = 1. - exp(-t*1.62);
        float radius = mix(29.,51.,fract(flight.w*.37));
        float willow = night && kind == 2. ? 1. : 0.;
        vec3 p = position + flight.xyz * drag * radius;
        p.y -= t*t*(5.4 + willow*3.8);
        p.x += 2.7*t*t;
        bool rising = night && age > 3.15 && clock >= -1.65;
        float ember = fract(flight.x*17.);
        if (rising) {
          float ascent = clamp((age-3.15)/1.65 - ember*.13,0.,1.);
          p = position + vec3(flight.x*.72,-112.*(1.-ascent)*(1.-.3*ascent),flight.z*.72);
        }
        vec4 view = modelViewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * view;
        float twinkle = .78 + .22*cos(t*17.+flight.y*50.);
        float intensity = (1.-smoothstep(.44,2.12+willow*.68,age))*twinkle*exp(-trail*.68);
        if (rising) intensity = trail > 0. ? 0. : .26 * (1.-ember);
        float fade = intensity*(1.-smoothstep(400.,950.,-view.z));
        if (fade <= .001 || (!rising && (clock < 0. || clock < age-.001 || age < lag)))
          gl_Position = vec4(2.,2.,2.,1.);
        gl_PointSize = clamp((1750.-trail*245.)/max(1.,-view.z),1.6,10.);
        vec3 hue = kind == 0. ? vec3(4.,1.68,.36) : kind == 1. ? vec3(.48,2.6,4.) :
                   kind == 2. ? vec3(4.,2.45,.62) : vec3(4.,.45,1.38);
        if (rising) hue = vec3(3.,1.52,.48);
        sparkle = mix(hue,vec3(4.,3.4,2.7),.68*exp(-age*6.))*fade;
      }`,
    fragmentShader: `
      varying vec3 sparkle;
      void main(){
        float glow = 1.-smoothstep(.04,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(sparkle,glow*glow);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Points(geometry, material);
}

/** All seasonal objects belong to the current world, including the generated signs. */
export function installNewYear(root: THREE.Group, map: MapId, year: number) {
  const group = new THREE.Group();
  root.add(group);
  const clock = { value: -1 };
  if (map === 'horizon') group.add(city(clock));
  const sites = Array.from({ length: 32 }, (_, i) => {
    const s = i < 4 ? START_S + 255 : i >= 26 ? FINISH_S + 100 : FINISH_S * i / 26;
    const p = roadToWorld(s, (i % 2 ? 1 : -1) * (65 + i * 19 % 120));
    return new THREE.Vector3(p.x, p.y + (map === 'air' ? -25 : 48 + i * 17 % 44), p.z);
  });
  const venue = map === 'horizon' ? buildHorizonVenue(group, year, sites, clock) : undefined;
  const delays = sites.map((_, i) => launchDelay(i, !!venue));
  const sparks = fireworks(clock, sites, !!venue, delays);
  group.add(sparks);
  const gold = new THREE.MeshStandardMaterial({
    color: colors[map], emissive: colors[map], emissiveIntensity: 1.7, roughness: .32, metalness: .46,
  });
  const lantern = map === 'desert' || map === 'volcano' || map === 'ice';
  const shape = lantern ? new THREE.LatheGeometry([
    new THREE.Vector2(.1,-.45), new THREE.Vector2(.31,-.29),
    new THREE.Vector2(.31,.29), new THREE.Vector2(.1,.45),
  ], 8) : new THREE.SphereGeometry(.14, 8, 6);
  const railOffset = map === 'air' || map === 'horizon' ? 8.48 : 9.35;
  const stations = [START_S + 35, 655, 1240, 2040, 2650, 3200, FINISH_S - 155, FINISH_S - 32];
  const lights = new THREE.InstancedMesh(shape, gold, stations.length * 42);
  const dummy = new THREE.Object3D();
  const wires: THREE.Vector3[] = [];
  const supports = new THREE.InstancedMesh(new THREE.CylinderGeometry(.06, .09, 4, 6),
    new THREE.MeshStandardMaterial({ color: 0x485067, metalness: .65, roughness: .4 }), stations.length * 6);
  const flags = map === 'pinecrest' || map === 'desert'
    ? new THREE.InstancedMesh(new THREE.ConeGeometry(.35, .75, 3), gold, stations.length * 20)
    : null;
  let index = 0;
  let supportIndex = 0;
  let flagIndex = 0;
  for (const s of stations) {
    for (const side of [-1, 1]) {
      let previous: THREE.Vector3 | undefined;
      for (let j = 0; j <= 20; j++) {
        const p = roadToWorld(s + j * 1.5, side * railOffset, 3.6 - Math.sin(j * Math.PI / 10) * .55);
        dummy.position.copy(p);
        dummy.updateMatrix();
        lights.setMatrixAt(index++, dummy.matrix);
        const point = dummy.position.clone();
        if (previous) wires.push(previous, point);
        previous = point;
        if (j % 10 === 0) {
          dummy.position.y -= 1.8;
          dummy.updateMatrix();
          supports.setMatrixAt(supportIndex++, dummy.matrix);
        }
        if (flags && j % 2 === 1) {
          dummy.position.y -= .47;
          dummy.rotation.z = Math.PI;
          dummy.updateMatrix();
          flags.setMatrixAt(flagIndex++, dummy.matrix);
          dummy.rotation.z = 0;
        }
      }
    }
  }
  group.add(lights, supports, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wires),
    new THREE.LineBasicMaterial({ color: 0x514a43 })));
  if (flags) group.add(flags);
  const signs = new Set<THREE.CanvasTexture>();
  function makeSign() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const texture = new THREE.CanvasTexture(canvas);
    signs.add(texture);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, toneMapped: false });
    function draw(label: string) {
      ctx.fillStyle = '#080e20';
      ctx.fillRect(0, 0, 1024, 128);
      ctx.fillStyle = '#ffcc70';
      ctx.fillRect(0, 0, 1024, 4);
      ctx.fillRect(0, 124, 1024, 4);
      for (const x of [22, 47, 977, 1002]) {
        ctx.save();
        ctx.translate(x, 64);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-6, -6, 12, 12);
        ctx.restore();
      }
      ctx.font = '900 74px sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowBlur = 12;
      ctx.shadowColor = '#ffb74c';
      ctx.fillStyle = '#fff1c2';
      ctx.fillText(label, 512, 91, 880);
      ctx.shadowBlur = 0;
      texture.needsUpdate = true;
    }
    return { material, draw };
  }
  const sign = makeSign();
  const wishes = new Map([
    [1240, 'WISHING YOU JOY'],
    [2650, 'PEACE & LOVE IN ' + year],
    [3200, 'MAY YOUR DREAMS TAKE FLIGHT'],
  ]);
  const panel = new THREE.PlaneGeometry(railOffset * 2 + .24, 2.2);
  const portals = [START_S + 35, FINISH_S - 32];
  if (map === 'cyberpunk' || map === 'horizon') portals.push(1240, 2650, 3200);
  const frame = new THREE.BoxGeometry(.24, 9.3, .24);
  for (const s of portals) {
    const sp = sampleTrack(s);
    const wish = venue && wishes.get(s);
    const display = wish ? makeSign() : sign;
    if (wish) display.draw(wish);
    const board = new THREE.Mesh(panel, display.material);
    board.position.copy(roadToWorld(s, 0, 8.1));
    board.rotation.y = Math.atan2(-sp.tangent.x, -sp.tangent.z);
    group.add(board);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(frame, gold);
      post.position.copy(roadToWorld(s, side * railOffset, 4.65));
      group.add(post);
    }
  }
  const greeting = 'HAPPY NEW YEAR  •  ' + year;
  let last = '';
  let previousTime = -4;
  let lastReport = -4;
  return {
    update(seconds: number, reduced: boolean, tier: FocusQualityTier, eye: THREE.Vector3, audible: boolean) {
      const label = seconds < -3 ? 'MIDNIGHT  •  ' + year : seconds < 0 ? String(Math.ceil(-seconds)) : greeting;
      if (label !== last) {
        last = label;
        sign.draw(label);
      }
      clock.value = reduced ? 2 : seconds;
      sparks.visible = !reduced && seconds >= -1.65;
      const rays = tier === 'low' ? 32 : tier === 'balanced' ? 72 : 112;
      sparks.geometry.setDrawRange(0, rays * sites.length * (venue ? 4 : 1));
      if (!venue) return;
      venue.updateSky(eye);
      venue.confetti.visible = !reduced && seconds >= 0 && tier !== 'low';
      venue.flash.intensity = 0;
      const elapsed = seconds - previousTime;
      previousTime = seconds;
      if (elapsed < 0) lastReport = seconds - 1;
      let report: THREE.Vector3 | undefined;
      for (let i = 0; i < sites.length; i++) {
        const site = sites[i];
        const distance = site.distanceTo(eye);
        if (distance > 425) continue;
        const sinceFirst = seconds - delays[i];
        if (sinceFirst < 0) continue;
        const age = sinceFirst % 4.8;
        const light = 6200 * Math.exp(-age * 4) * (1 - THREE.MathUtils.smoothstep(distance, 85, 220));
        if (!reduced && tier !== 'low' && light > venue.flash.intensity) {
          venue.flash.position.copy(site);
          venue.flash.color.setHex(shellTints[i % 4]);
          venue.flash.intensity = light;
        }
        // Sound reaches the moving listener after the flash. Skip discontinuities on seeks.
        const delay = distance / 343;
        if (audible && elapsed > 0 && elapsed < .25 && age >= delay && age - delay < elapsed &&
          seconds - lastReport > .52) {
          report = site;
          lastReport = seconds;
        }
      }
      return report;
    },
    dispose() {
      group.removeFromParent();
      group.traverse(object => {
        if (object instanceof THREE.InstancedMesh) object.dispose();
      });
      const resources = new Set<{ dispose(): void }>(signs);
      group.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Line) {
          resources.add(object.geometry);
          resources.add(object.material);
        }
      });
      resources.forEach(resource => resource.dispose());
    },
  };
}
