import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { FocusQualityTier } from './inFocusShader';

/** Bound the full-resolution depth/color pass on high-DPI displays. */
export function racePixelRatio(width: number, height: number, dpr: number, tier: FocusQualityTier) {
  const budget = tier === 'ultra' ? 4_000_000 : tier === 'balanced' ? 2_300_000 : 1_500_000;
  return Math.min(dpr, tier === 'ultra' ? 2 : 1.5, Math.sqrt(budget / Math.max(1, width * height)));
}

export function speedBlur(kmh: number, reduced: boolean) {
  return reduced ? 0 : THREE.MathUtils.smoothstep(kmh, 95, 225) * .023;
}

/** One scene render. Opposed depth samples cancel flat slopes and darken nearby concavities. */
export class RaceEffects {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
  });
  private readonly uniforms = {
    frame: { value: this.target.texture },
    depthMap: { value: this.target.depthTexture },
    clipRange: { value: new THREE.Vector2() },
    projectionScale: { value: new THREE.Vector2() },
    outer: { value: 0 },
    blurAmount: { value: 0 },
    ultra: { value: false },
  };
  private readonly material = new THREE.ShaderMaterial({
    uniforms: this.uniforms,
    depthTest: false, depthWrite: false,
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy,0.,1.);
      }`,
    fragmentShader: `
      uniform sampler2D frame, depthMap;
      uniform vec2 clipRange, projectionScale;
      uniform float outer, blurAmount;
      uniform bool ultra;
      varying vec2 coord;

      float distanceAt(vec2 p) {
        float d = texture2D(depthMap,p).r;
        return clipRange.x * clipRange.y / mix(clipRange.y,clipRange.x,d);
      }

      float cavity(vec2 delta, float z, float radius) {
        float a = z - distanceAt(coord + delta);
        float b = z - distanceAt(coord - delta);
        float range = 1. - smoothstep(radius, radius * 4., max(abs(a),abs(b)));
        return range * smoothstep(.025, .85, (a+b)/radius);
      }

      void main() {
        vec3 color = texture2D(frame, coord).rgb;
        float z = distanceAt(coord);
        if (z < outer) {
          vec2 stepUV = projectionScale * (.18 / max(1., z));
          float ao = cavity(vec2(stepUV.x,0.),z,.18) + cavity(vec2(0.,stepUV.y),z,.18);
          if (ultra) {
            ao += cavity(stepUV * 1.6,z,.41) + cavity(stepUV * vec2(-1.6,1.6),z,.41);
            ao *= .5;
          }
          color *= 1. - ao * .18 * (1.-smoothstep(outer*.48,outer,z));
        }
        vec2 radial = coord - vec2(.5,.52);
        float edge = smoothstep(.21,.52,length(radial * vec2(1.,.65)));
        if (blurAmount * edge > .0001) {
          vec2 stride = radial * (blurAmount * edge * .25);
          color = (color*2. + texture2D(frame, coord-stride).rgb
            + texture2D(frame, coord-2.*stride).rgb + texture2D(frame, coord-3.*stride).rgb
            + texture2D(frame, coord-4.*stride).rgb) / 6.;
        }
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  private readonly quad = new FullScreenQuad(this.material);

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera,
    outer: number, blur: number, ultra: boolean) {
    const { width, height } = renderer.domElement;
    this.target.setSize(width, height);
    const projection = camera.projectionMatrix.elements;
    this.uniforms.projectionScale.value.set(projection[0] * .5, projection[5] * .5);
    this.uniforms.clipRange.value.set(camera.near, camera.far);
    this.uniforms.outer.value = outer;
    this.uniforms.blurAmount.value = blur;
    this.uniforms.ultra.value = ultra;
    renderer.setRenderTarget(this.target);
    try {
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(null);
    }
    this.quad.render(renderer);
  }

  dispose() {
    this.target.dispose();
    this.material.dispose();
    this.quad.dispose();
  }
}
