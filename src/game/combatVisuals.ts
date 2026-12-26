import * as T from 'three';

type Track = <A extends { dispose(): void }>(asset: A) => A;

// Each plate has its own UV square so the bevel stays attached when the field breaks.
export function createShield(track: Track) {
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  // Longitudinal stations: distance, half width and canopy height.
  const profile = [
    [-2.34, 0.83, 0.62],
    [-1.94, 1.21, 0.96],
    [-1.23, 1.31, 1.32],
    [-0.56, 1.27, 1.96],
    [0.28, 1.24, 2.04],
    [1.05, 1.3, 1.89],
    [1.84, 1.25, 1.24],
    [2.22, 0.94, 0.89],
  ];
  const stations = profile.map(([z, w, h]) =>
    [
      [-w, 0.12],
      [-w, 0.38],
      [-w * 0.81, h * 0.73],
      [-w * 0.43, h],
      [w * 0.43, h],
      [w * 0.81, h * 0.73],
      [w, 0.38],
      [w, 0.12],
    ].map(([x, y]) => new T.Vector3(x, y, z)),
  );
  function plate(a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) {
    const start = positions.length / 3;
    for (const p of [a, b, c, d]) positions.push(p.x, p.y, p.z);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1],
      b = stations[i];
    for (let j = 1; j < a.length; j++) plate(a[j - 1], a[j], b[j], b[j - 1]);
  }
  for (const cap of [stations[0], stations[stations.length - 1]]) {
    for (let i = 0; i < 3; i++) plate(cap[i], cap[i + 1], cap[6 - i], cap[7 - i]);
  }
  const geo = track(new T.BufferGeometry());
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = track(
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      uniforms: { time: { value: 0 }, strength: { value: 1 }, fracture: { value: 0 } },
      vertexShader: `
      uniform float fracture;
      varying vec2 vUv;
      varying vec3 local;
      varying float rim;
      void main(){
        vUv=uv;
        local=position;
        vec3 axis=normal*sign(dot(normal,position-vec3(0.,.45,0.)));
        vec4 eye=modelViewMatrix*vec4(position+axis*fracture*.46,1.);
        rim=pow(1.-abs(dot(normalize(normalMatrix*normal),normalize(eye.xyz))),2.);
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `
      uniform float time, strength, fracture;
      varying vec2 vUv;
      varying vec3 local;
      varying float rim;
      void main(){
        vec2 edges=min(vUv,1.-vUv);
        float d=min(edges.x,edges.y);
        float aa=max(fwidth(d),.002);
        float bevel=1.-smoothstep(.012,.016+aa,d);
        float seam=exp(-22.*d);
        float corners=1.-smoothstep(.09,.125,edges.x+edges.y);
        float trim=1.-smoothstep(.035,.06,abs(local.y-.26));
        float sweep=pow(max(0.,cos(local.z*1.22-time*3.4+local.y*.7)),18.);
        float glint=pow(max(0.,sin(local.x*2.+local.y*3.-local.z)),10.);
        vec3 tint=mix(vec3(.012,.14,.38),vec3(.035,.64,1.),rim+.28*sweep);
        tint=mix(tint,vec3(.64,.95,1.),min(1.,bevel*.48+corners+trim*.45+fracture+glint*.28));
        float alpha=.042+rim*.26+seam*.13+bevel*.14+corners*.52+trim*.32+sweep*(.09+seam*.45)+fracture*.32;
        gl_FragColor=vec4(tint,alpha*strength);
        #include <colorspace_fragment>
      }`,
    }),
  );
  const mesh = new T.Mesh(geo, mat);
  mesh.visible = false;
  let previous = 0,
    brokenAt = -1;
  return {
    mesh,
    update(remaining: number, flash: number, time: number, reduced: boolean) {
      if (remaining > 0 || time < brokenAt) brokenAt = -1;
      else if (previous > 0 && flash > 0) brokenAt = time;
      previous = remaining;
      const broken = brokenAt >= 0 ? Math.min(1, (time - brokenAt) / 0.19) : 1;
      mesh.visible = remaining > 0 || broken < 1;
      mat.uniforms.time.value = reduced ? 0 : time;
      mat.uniforms.fracture.value = reduced || broken === 1 ? 0 : broken;
      mat.uniforms.strength.value = remaining > 0 ? Math.min(1, remaining * 6) : 1 - broken;
    },
  };
}

// Forked electrical channels. Crossed ribbons keep each spark visible from above and behind.
export function createDischarge(track: Track) {
  const vertices: number[] = [],
    colors: number[] = [];
  let seed = 13;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function segment(a: T.Vector3, b: T.Vector3, width: number) {
    const across = new T.Vector3(b.z - a.z, 0, a.x - b.x).normalize();
    for (const axis of [across, new T.Vector3(0, 1, 0)]) {
      for (const size of [3, 1]) {
        const offset = axis.clone().multiplyScalar(size * width);
        const points = [
          a.clone().sub(offset),
          a.clone().add(offset),
          b.clone().add(offset),
          b.clone().sub(offset),
        ];
        for (const i of [0, 1, 2, 0, 2, 3]) {
          vertices.push(...points[i].toArray());
          if (size === 1) colors.push(0.55, 0.91, 1);
          else colors.push(0.01, 0.072, 0.19);
        }
      }
    }
  }
  function bolt(start: T.Vector3, angle: number, length: number, n: number, fork: boolean) {
    let a = start;
    for (let j = 1; j <= n; j++) {
      const t = j / n,
        r = length * t,
        jitter = (rand() - 0.5) * length * 0.095;
      const b = new T.Vector3(
        start.x + r * Math.cos(angle) - jitter * Math.sin(angle),
        T.MathUtils.lerp(start.y, 0.12, t) + rand() * 0.66 * (1 - t),
        start.z + r * Math.sin(angle) + jitter * Math.cos(angle),
      );
      segment(a, b, (fork ? 0.009 : 0.018) * (1 - 0.65 * t));
      if (!fork && (j === 5 || j === 10))
        bolt(b, angle + (rand() > 0.5 ? 1 : -1) * 0.62, length * 0.28, 6, true);
      a = b;
    }
  }
  for (let i = 0; i < 10; i++)
    bolt(new T.Vector3(0, 0.91, 0), (i * Math.PI) / 5 + rand() * 0.28, 8 + rand() * 4, 16, false);
  const geo = track(new T.BufferGeometry());
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const mesh = new T.Mesh(
    geo,
    track(
      new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    ),
  );
  mesh.material.forceSinglePass = true;
  mesh.visible = false;
  return {
    mesh,
    update(remaining: number, reduced: boolean) {
      mesh.visible = remaining > 0;
      if (!mesh.visible) return;
      const elapsed = 1 - Math.min(1, remaining / 0.78);
      const reach = 0.13 + 0.87 * (1 - (1 - elapsed) ** 4);
      mesh.scale.set(reach, 1, reach);
      mesh.material.opacity = (reduced ? 0.56 : 0.84 + 0.14 * Math.sin(elapsed * 32)) * (1 - elapsed ** 2);
    },
  };
}

// Uneven tapered jets of debris radiating from an impact, batched in a single mesh.
export function impactStreaks() {
  const positions: number[] = [],
    colors: number[] = [];
  for (let i = 0; i < 45; i++) {
    const a = Math.random() * Math.PI * 2,
      x = Math.cos(a),
      z = Math.sin(a);
    const end = 0.34 + Math.random() * 0.71,
      start = end * (0.32 + Math.random() * 0.5);
    const width = 0.004 + Math.random() * 0.013,
      rise = Math.random() ** 3 * 0.46;
    for (const [r, w, h, light] of [
      [start, 0, 0, 0.02],
      [end * 0.92, width, width, 0.68],
      [end, 0, 0, 1],
      [start, 0, 0, 0.02],
      [end, 0, 0, 1],
      [end * 0.92, -width, -width, 0.68],
    ]) {
      positions.push(r * x - w * z, r * rise + h, r * z + w * x);
      colors.push(light, light, light);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  return geo;
}

/** Forked 3D jagged lightning arc geometry exclusively for Electrical weapon & hazard strikes. */
export function electricArcStreaks(): T.BufferGeometry {
  const vertices: number[] = [];
  const colors: number[] = [];
  let seed = 4721;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const addSeg = (a: T.Vector3, b: T.Vector3, width: number) => {
    const side = new T.Vector3(b.z - a.z, 0, a.x - b.x);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    else side.normalize();
    for (const axis of [side, new T.Vector3(0, 1, 0)]) {
      for (const mul of [2.5, 1]) {
        const off = axis.clone().multiplyScalar(mul * width);
        const pts = [
          a.clone().sub(off),
          a.clone().add(off),
          b.clone().add(off),
          b.clone().sub(off),
        ];
        for (const i of [0, 1, 2, 0, 2, 3]) {
          vertices.push(pts[i].x, pts[i].y, pts[i].z);
          if (mul === 1) colors.push(0.85, 0.97, 1.0);
          else colors.push(0.08, 0.56, 1.0);
        }
      }
    }
  };
  for (let arm = 0; arm < 12; arm++) {
    const baseAngle = (arm / 12) * Math.PI * 2 + rand() * 0.2;
    let cur = new T.Vector3(0, 0.35, 0);
    const totalLen = 0.8 + rand() * 0.45;
    for (let step = 1; step <= 6; step++) {
      const frac = step / 6;
      const jit = (rand() - 0.5) * 0.28;
      const next = new T.Vector3(
        Math.cos(baseAngle) * totalLen * frac - Math.sin(baseAngle) * jit,
        0.35 + (rand() - 0.3) * 0.32 * (1 - frac * 0.4),
        Math.sin(baseAngle) * totalLen * frac + Math.cos(baseAngle) * jit,
      );
      addSeg(cur, next, 0.024 * (1 - frac * 0.45));
      cur = next;
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  return geo;
}
