import * as THREE from 'three';
import type { MapId } from './maps';

interface BiomeEnvSpec {
  skyHex: number;
  horizonHex: number;
  groundHex: number;
  sunHex: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  accentHex?: number;
  accentAltHex?: number;
}

const BIOME_ENV_SPECS: Record<MapId, BiomeEnvSpec> = {
  pinecrest: {
    skyHex: 0x5f9bd6,
    horizonHex: 0xe6d2b5,
    groundHex: 0x2d3f26,
    sunHex: 0xfff1d0,
    sunIntensity: 5.5,
    sunPos: [8, 12, -16],
  },
  cyberpunk: {
    skyHex: 0x0b112e,
    horizonHex: 0x2a1454,
    groundHex: 0x0c0e1c,
    sunHex: 0x22d3ee,
    sunIntensity: 6.2,
    sunPos: [-12, 8, -10],
    accentHex: 0xf43f8e,
    accentAltHex: 0x38bdf8,
  },
  volcano: {
    skyHex: 0x2e1008,
    horizonHex: 0xa1330e,
    groundHex: 0xff621a,
    sunHex: 0xffc078,
    sunIntensity: 5.8,
    sunPos: [6, 7, -14],
    accentHex: 0xff4500,
    accentAltHex: 0xf59e0b,
  },
  ice: {
    skyHex: 0x6cb4f0,
    horizonHex: 0xeef8ff,
    groundHex: 0x7cb9dc,
    sunHex: 0xffffff,
    sunIntensity: 6.0,
    sunPos: [10, 14, -12],
    accentHex: 0x38bdf8,
  },
  horizon: {
    skyHex: 0x10193f, horizonHex: 0xf69974, groundHex: 0x232345,
    sunHex: 0xbcd8ff, sunIntensity: 5.2, sunPos: [9, 12, -16],
    accentHex: 0xffad46, accentAltHex: 0x75bfff,
  },
  air: {
    skyHex: 0x2563eb,
    horizonHex: 0xe0f2fe,
    groundHex: 0xcbe7fb,
    sunHex: 0xfffbeb,
    sunIntensity: 6.3,
    sunPos: [12, 16, -12],
    accentHex: 0x38bdf8,
    accentAltHex: 0xfbbf24,
  },
  desert: {
    skyHex: 0x2563eb,
    horizonHex: 0xfde68a,
    groundHex: 0xc27830,
    sunHex: 0xfff5d6,
    sunIntensity: 6.4,
    sunPos: [14, 15, -14],
    accentHex: 0xf59e0b,
  },
};

/**
 * Generates a lightweight, biome-authentic PMREM reflection probe for metallic karts,
 * wet cyberpunk rain puddles, icy clearcoat, and brushed guardrails.
 */
export function generateBiomeEnvironmentTexture(
  renderer: THREE.WebGLRenderer,
  mapId: MapId,
): THREE.Texture {
  const spec = BIOME_ENV_SPECS[mapId];
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  // Gradient hemisphere sky/ground box enclosure so PMREM has rich directional contrast
  const skyDomeMat = track(
    new THREE.MeshBasicMaterial({ color: spec.skyHex, side: THREE.BackSide }),
  );
  const skyBox = new THREE.Mesh(track(new THREE.SphereGeometry(28, 24, 16)), skyDomeMat);
  envScene.add(skyBox);

  const horizonBand = new THREE.Mesh(
    track(new THREE.CylinderGeometry(26, 26, 12, 24, 1, true)),
    track(new THREE.MeshBasicMaterial({ color: spec.horizonHex, side: THREE.BackSide })),
  );
  horizonBand.position.y = -1;
  envScene.add(horizonBand);

  const groundDisc = new THREE.Mesh(
    track(new THREE.CircleGeometry(26, 24)),
    track(new THREE.MeshBasicMaterial({ color: spec.groundHex, side: THREE.DoubleSide })),
  );
  groundDisc.rotation.x = Math.PI / 2;
  groundDisc.position.y = -9;
  envScene.add(groundDisc);

  // Key solar / key light panel
  const sunPanel = new THREE.Mesh(
    track(new THREE.PlaneGeometry(10, 10)),
    track(
      new THREE.MeshBasicMaterial({
        color: spec.sunHex,
        side: THREE.DoubleSide,
      }),
    ),
  );
  sunPanel.material.color.multiplyScalar(spec.sunIntensity);
  sunPanel.position.set(...spec.sunPos);
  sunPanel.lookAt(0, 0, 0);
  envScene.add(sunPanel);

  // Biome-specific neon or magma reflection strips
  if (spec.accentHex !== undefined) {
    const stripA = new THREE.Mesh(
      track(new THREE.PlaneGeometry(16, 4.5)),
      track(new THREE.MeshBasicMaterial({ color: spec.accentHex, side: THREE.DoubleSide })),
    );
    stripA.material.color.multiplyScalar(4.4);
    stripA.position.set(14, 3, -6);
    stripA.lookAt(0, 0, 0);
    envScene.add(stripA);
  }
  if (spec.accentAltHex !== undefined) {
    const stripB = new THREE.Mesh(
      track(new THREE.PlaneGeometry(14, 4.0)),
      track(new THREE.MeshBasicMaterial({ color: spec.accentAltHex, side: THREE.DoubleSide })),
    );
    stripB.material.color.multiplyScalar(4.0);
    stripB.position.set(-14, 4, 8);
    stripB.lookAt(0, 0, 0);
    envScene.add(stripB);
  }

  const target = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  disposables.forEach((d) => d.dispose());
  return target.texture;
}
