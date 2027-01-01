import * as THREE from 'three';
import type { InFocusUniformState } from './inFocusShader';
import type { MapId } from './maps';
import { TRACK_SAMPLES } from './trackMath';

const haze: Record<MapId, number> = {
  pinecrest: 0xfff6ed, ice: 0xe0f4ff, cyberpunk: 0x8668c9, volcano: 0xb17665,
  desert: 0xffdcad, air: 0xf1f9ff, horizon: 0x897bc7,
};

/** One batch of camera-facing, altitude-relative cloud banks. Fade before the
 * camera reaches a bank and beyond the active quality tier's viewing range. */
export function installCloudBanks(root: THREE.Group, map: MapId, texture: THREE.Texture, focus?: InFocusUniformState) {
  const skyway = map === 'air' || map === 'horizon';
  const material = new THREE.MeshBasicMaterial({
    map: texture, color: haze[map], transparent: true, depthWrite: false,
    opacity: skyway ? 0.67 : map === 'cyberpunk' ? 0.29 : 0.46,
  });
  material.onBeforeCompile = shader => {
    shader.uniforms.bankRange = focus?.uFocusOuter ?? { value: 74 };
    shader.vertexShader = 'uniform float bankRange; varying float bankAlpha;\n' +
      shader.vertexShader.replace('#include <project_vertex>', `
        vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
        float bankDistance = length(mvPosition.xyz);
        bankAlpha = smoothstep(18., 44., bankDistance)
          * (1. - smoothstep(2.5 * bankRange, 5. * bankRange, bankDistance));
        mvPosition.xy += position.xy * vec2(instanceMatrix[0].x, instanceMatrix[1].y);
        gl_Position = bankAlpha > 0.0 ? projectionMatrix * mvPosition : vec4(2., 2., 2., 1.);
      `);
    shader.fragmentShader = 'varying float bankAlpha;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= bankAlpha;');
  };
  const sites = TRACK_SAMPLES.filter((_, i) => i % 11 === 3);
  const geometry = new THREE.PlaneGeometry();
  const banks = new THREE.InstancedMesh(geometry, material, sites.length * 4);
  banks.name = 'Valley cloud banks';
  const matrix = new THREE.Matrix4();
  sites.forEach(({ pos, right }, i) => {
    const side = (i % 2 ? 1 : -1);
    const below = skyway && i % 3 !== 0;
    const altitude = below ? -29 - 6 * Math.cos(i) : 48 + 19 * Math.sin(i * 1.7);
    for (let j = 0; j < 4; j++) {
      const offset = side * ((skyway ? 46 : 75) + 18 * Math.sin(i * 4) + j * 8);
      const width = 52 + 23 * Math.sin(i + j * 2);
      matrix.makeScale(width, width * (j === 1 ? 0.43 : 0.29), 1);
      matrix.setPosition(pos.x + right.x * offset, pos.y + altitude + 5 * Math.sin(i + j),
        pos.z + right.z * offset + (j - 1.5) * 12);
      banks.setMatrixAt(i * 4 + j, matrix);
    }
  });
  root.add(banks);
  return () => {
    banks.dispose();
    geometry.dispose();
    material.dispose();
  };
}
