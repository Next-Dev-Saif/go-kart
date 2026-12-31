import { ROAD_HALF_WIDTH } from './trackMath';
import * as THREE from 'three';

export type FocusQualityTier = 'low' | 'balanced' | 'ultra';

export type FocusSurfaceMode =
  | 'asphalt'
  | 'rock'
  | 'meadow'
  | 'cyber'
  | 'volcano'
  | 'ice'
  | 'metal'
  | 'wood'
  | 'foliage'
  | 'sand'
  | 'skydeck';

export interface FocusPresetConfig {
  label: string;
  innerRadius: number;
  outerRadius: number;
  detailStrength: number;
  enableAdvancedFx: boolean;
}

export const FOCUS_QUALITY_STORAGE_KEY = 'apex-ridge-focus-quality-v1';

export const FOCUS_PRESETS: Record<FocusQualityTier, FocusPresetConfig> = {
  low: {
    label: 'Crisp',
    innerRadius: 24,
    outerRadius: 46,
    detailStrength: 0.6,
    enableAdvancedFx: false,
  },
  balanced: {
    label: 'Balanced',
    innerRadius: 38,
    outerRadius: 74,
    detailStrength: 1.0,
    enableAdvancedFx: true,
  },
  ultra: {
    label: 'Ultra',
    innerRadius: 52,
    outerRadius: 98,
    detailStrength: 1.24,
    enableAdvancedFx: true,
  },
};

export interface InFocusUniformState {
  uFocusCenter: { value: THREE.Vector3 };
  uFocusInner: { value: number };
  uFocusOuter: { value: number };
  uFocusStrength: { value: number };
  uFocusFx: { value: number };
  uFocusTime: { value: number };
}

export interface InFocusMaterialOptions {
  mode: FocusSurfaceMode;
  strength?: number;
  triplanar?: boolean;
  roadWear?: boolean;
  puddles?: boolean;
  emberCracks?: boolean;
  snowGlint?: boolean;
  slopeMoss?: boolean;
  windSway?: boolean;
  snowFrosted?: boolean;
}

/** Load persisted quality preset safely (SSR / headless safe). */
export function loadFocusQuality(fallback: FocusQualityTier = 'balanced'): FocusQualityTier {
  try {
    const raw = window.localStorage.getItem(FOCUS_QUALITY_STORAGE_KEY);
    if (raw === 'low' || raw === 'balanced' || raw === 'ultra') return raw;
  } catch {
    // Ignore storage unavailability in tests/headless contexts
  }
  return fallback;
}

/** Save focus quality preset safely. */
export function saveFocusQuality(tier: FocusQualityTier): void {
  try {
    window.localStorage.setItem(FOCUS_QUALITY_STORAGE_KEY, tier);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Pure GLSL-equivalent radial focus weight (`1.0` inside `innerRadius`, smooth fade to `0.0` at `outerRadius`).
 */
export function computeFocusWeight(distance: number, innerRadius: number, outerRadius: number): number {
  const span = Math.max(0.001, outerRadius - innerRadius);
  const t = Math.max(0, Math.min(1, (distance - innerRadius) / span));
  return 1 - t * t * (3 - 2 * t);
}

/**
 * Compute speed-adaptive focus sphere radii so high-speed sprints keep upcoming braking asphalt in crisp focus.
 */
export function computePresetRadii(
  tier: FocusQualityTier,
  speedKmh: number,
): { innerRadius: number; outerRadius: number } {
  const preset = FOCUS_PRESETS[tier];
  const speedRatio = Math.max(0, Math.min(1, (speedKmh - 80) / 140));
  const boostStretch = tier === 'low' ? 0 : speedRatio * 10;
  return {
    innerRadius: preset.innerRadius + boostStretch * 0.45,
    outerRadius: preset.outerRadius + boostStretch,
  };
}

/** Allocate a shared uniform block consumed by all world PBR materials. */
export function createFocusUniformState(tier: FocusQualityTier = 'balanced'): InFocusUniformState {
  const preset = FOCUS_PRESETS[tier];
  return {
    uFocusCenter: { value: new THREE.Vector3() },
    uFocusInner: { value: preset.innerRadius },
    uFocusOuter: { value: preset.outerRadius },
    uFocusStrength: { value: preset.detailStrength },
    uFocusFx: { value: preset.enableAdvancedFx ? 1 : 0 },
    uFocusTime: { value: 0 },
  };
}

/** Update shared focus sphere uniforms once per rendered frame. */
export function updateFocusUniforms(
  state: InFocusUniformState,
  cameraPos: THREE.Vector3,
  time: number,
  speedKmh: number,
  tier: FocusQualityTier,
): void {
  const preset = FOCUS_PRESETS[tier];
  const radii = computePresetRadii(tier, speedKmh);
  state.uFocusCenter.value.copy(cameraPos);
  state.uFocusInner.value = radii.innerRadius;
  state.uFocusOuter.value = radii.outerRadius;
  state.uFocusStrength.value = preset.detailStrength;
  state.uFocusFx.value = preset.enableAdvancedFx ? 1 : 0;
  state.uFocusTime.value = time;
}

const MODE_INT: Record<FocusSurfaceMode, number> = {
  asphalt: 0,
  rock: 1,
  meadow: 2,
  cyber: 3,
  volcano: 4,
  ice: 5,
  metal: 6,
  wood: 7,
  foliage: 8,
  sand: 9,
  skydeck: 10,
};

const GLSL_NOISE_LIB = /* glsl */ `
uniform vec3 uFocusCenter;
uniform float uFocusInner;
uniform float uFocusOuter;
uniform float uFocusStrength;
uniform float uFocusFx;
uniform float uFocusTime;

varying vec3 vFocusWorldPos;
varying vec3 vFocusWorldNormal;
varying vec2 vFocusUv;

float focus_hash21(vec2 p) {
  // Wrap lattice indices before hashing. Multiplying distant track coordinates
  // by hundreds otherwise loses the fraction and turns the grain into stripes.
  p = fract(mod(p, 4093.0) * vec2(0.1031, 0.11369));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float focus_noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = focus_hash21(i);
  float b = focus_hash21(i + vec2(1.0, 0.0));
  float c = focus_hash21(i + vec2(0.0, 1.0));
  float d = focus_hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float focus_fbm2(vec2 p) {
  float v = 0.0;
  v += 0.56 * focus_noise2(p);
  v += 0.30 * focus_noise2(p * 2.13 + vec2(7.3, 11.1));
  v += 0.14 * focus_noise2(p * 4.41 - vec2(3.7, 5.9));
  return v;
}

float focus_triplanarFbm(vec3 p, vec3 nAbs) {
  vec3 w = nAbs / max(nAbs.x + nAbs.y + nAbs.z, 0.0001);
  return focus_fbm2(p.yz) * w.x + focus_fbm2(p.xz) * w.y + focus_fbm2(p.xy) * w.z;
}

vec3 focus_triplanarGrad(vec3 p, vec3 nAbs, float scale, float eps) {
  if (uFocusFx < 0.5) return vec3(0.0);
  float center = focus_triplanarFbm(p * scale, nAbs);
  float gx = focus_triplanarFbm((p + vec3(eps, 0.0, 0.0)) * scale, nAbs) - center;
  float gy = focus_triplanarFbm((p + vec3(0.0, eps, 0.0)) * scale, nAbs) - center;
  float gz = focus_triplanarFbm((p + vec3(0.0, 0.0, eps)) * scale, nAbs) - center;
  return vec3(gx, gy, gz) / max(eps, 0.001);
}
`;

function buildCacheKey(opts: Required<InFocusMaterialOptions>): string {
  return [
    'infocus_v2',
    opts.mode,
    opts.strength.toFixed(2),
    opts.triplanar ? 'T' : 't',
    opts.roadWear ? 'W' : 'w',
    opts.puddles ? 'P' : 'p',
    opts.emberCracks ? 'E' : 'e',
    opts.snowGlint ? 'G' : 'g',
    opts.slopeMoss ? 'M' : 'm',
    opts.windSway ? 'S' : 's',
    opts.snowFrosted ? 'F' : 'f',
  ].join(':');
}

/**
 * Inject camera-centered In-Focus Sphere PBR micro-detail, triplanar rock strata,
 * rain puddles, volcanic ember seams, arctic snow glints, and foliage wind sway via `onBeforeCompile`.
 */
export function applyInFocusMaterial<T extends THREE.MeshStandardMaterial>(
  material: T,
  uniformState: InFocusUniformState | undefined,
  options: InFocusMaterialOptions,
): T {
  if (!uniformState) return material;
  const cfg: Required<InFocusMaterialOptions> = {
    mode: options.mode,
    strength: options.strength ?? 1.0,
    triplanar: options.triplanar ?? (options.mode === 'rock' || options.mode === 'volcano'),
    roadWear: options.roadWear ?? options.mode === 'asphalt',
    puddles: options.puddles ?? false,
    emberCracks: options.emberCracks ?? false,
    snowGlint: options.snowGlint ?? false,
    slopeMoss: options.slopeMoss ?? false,
    windSway: options.windSway ?? options.mode === 'foliage',
    snowFrosted: options.snowFrosted ?? false,
  };

  const cacheKey = buildCacheKey(cfg);
  material.customProgramCacheKey = () => cacheKey;
  const prevCompile = material.onBeforeCompile;

  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(material, shader, renderer);

    shader.uniforms.uFocusCenter = uniformState.uFocusCenter;
    shader.uniforms.uFocusInner = uniformState.uFocusInner;
    shader.uniforms.uFocusOuter = uniformState.uFocusOuter;
    shader.uniforms.uFocusStrength = uniformState.uFocusStrength;
    shader.uniforms.uFocusFx = uniformState.uFocusFx;
    shader.uniforms.uFocusTime = uniformState.uFocusTime;

    const swayFlag = cfg.windSway ? '1' : '0';

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uFocusCenter;
uniform float uFocusInner;
uniform float uFocusOuter;
uniform float uFocusFx;
uniform float uFocusTime;
varying vec3 vFocusWorldPos;
varying vec3 vFocusWorldNormal;
varying vec2 vFocusUv;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#if ${swayFlag} == 1
  if ( uFocusFx > 0.5 ) {
    vec4 swayWp = vec4( transformed, 1.0 );
    #ifdef USE_BATCHING
      swayWp = batchingMatrix * swayWp;
    #endif
    #ifdef USE_INSTANCING
      swayWp = instanceMatrix * swayWp;
    #endif
    swayWp = modelMatrix * swayWp;
    float swayDist = distance( swayWp.xyz, uFocusCenter );
    float swayFocusW = 1.0 - smoothstep( uFocusInner, uFocusOuter, swayDist );
    float heightMask = smoothstep( 0.6, 8.0, position.y );
    if ( swayFocusW > 0.01 ) {
      float gustA = sin( uFocusTime * 2.2 + swayWp.x * 0.27 + swayWp.z * 0.21 );
      float gustB = cos( uFocusTime * 3.0 + swayWp.z * 0.33 - swayWp.x * 0.16 );
      transformed.x += gustA * 0.085 * heightMask * swayFocusW;
      transformed.z += gustB * 0.065 * heightMask * swayFocusW;
    }
  }
#endif`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 focusWp = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  focusWp = batchingMatrix * focusWp;
#endif
#ifdef USE_INSTANCING
  focusWp = instanceMatrix * focusWp;
#endif
vFocusWorldPos = ( modelMatrix * focusWp ).xyz;
vFocusUv = vec2(uv.x, -vFocusWorldPos.z / 12.0);
// Three already corrected the normal for nonuniform instance scale.
vFocusWorldNormal = transformDirectionByInverseViewMatrix( transformedNormal, viewMatrix );`,
      );

    const modeId = MODE_INT[cfg.mode];
    const modeStrength = cfg.strength.toFixed(3);
    const triFlag = cfg.triplanar ? '1' : '0';
    const wearFlag = cfg.roadWear ? '1' : '0';
    const puddleFlag = cfg.puddles ? '1' : '0';
    const emberFlag = cfg.emberCracks ? '1' : '0';
    const glintFlag = cfg.snowGlint ? '1' : '0';
    const mossFlag = cfg.slopeMoss ? '1' : '0';
    const frostFlag = cfg.snowFrosted ? '1' : '0';

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${GLSL_NOISE_LIB}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float focusDist = distance( vFocusWorldPos, uFocusCenter );
float focusW = ( 1.0 - smoothstep( uFocusInner, uFocusOuter, focusDist ) ) * uFocusStrength * ${modeStrength};
float focusRoughDelta = 0.0;
vec3 focusGradW = vec3( 0.0 );
float focusNormalScale = 0.0;
float focusPuddleMask = 0.0;
vec3 focusEmissiveAdd = vec3( 0.0 );

if ( focusW > 0.004 ) {
  vec3 focusNAbs = abs( normalize( vFocusWorldNormal ) );
  float fw = clamp( focusW, 0.0, 1.4 );

  vec3 baseAlbedo = diffuseColor.rgb;
  #if ${wearFlag} == 1
    // UVs follow the banked road. The two polished wheel paths wander within each lane.
    float lateral = (vFocusUv.x - 0.5) * ${(ROAD_HALF_WIDTH * 2).toFixed(2)};
    float bend = sin(vFocusUv.y * 0.62) * 0.32 + sin(vFocusUv.y * 0.17) * 0.52;
    float wearLane = abs(abs(lateral - bend) - 2.8);
    float tyrePath = 1.0 - smoothstep(0.14, 0.62, abs(wearLane - 0.94));
    float shoulderDust = smoothstep(5.7, 7.55, abs(lateral));
    float abrasion = focus_noise2(vec2(lateral * 11.0, vFocusUv.y * 1.6));
    float wear = tyrePath * (0.35 + 0.65 * abrasion);
    diffuseColor.rgb *= 1.0 - wear * 0.18 + shoulderDust * 0.13;
    focusRoughDelta += (shoulderDust * 0.12 - wear * 0.15) * fw;
  #endif
  #if ${modeId} == 0
    // Asphalt macro+micro aggregate + rubberized wear grain inside focus sphere
    float aggCoarse = focus_noise2( vFocusWorldPos.xz * 1.45 );
    float aggFine = focus_noise2( vFocusWorldPos.xz * 7.8 );
    float aggGrain = focus_noise2( vFocusWorldPos.xz * 24.5 );
    diffuseColor.rgb *= mix( 0.90, 1.09, aggGrain * 0.6 + aggFine * 0.4 );
    focusRoughDelta += ( aggFine - 0.5 ) * 0.22 * fw;
    focusGradW = focus_triplanarGrad( vFocusWorldPos, focusNAbs, 3.6, 0.06 );
    focusNormalScale = 0.045 * fw;
    #if ${wearFlag} == 1
      float seamMask = 1.0 - smoothstep(0.002, 0.009, abs(fract(vFocusUv.y * 0.42 + aggCoarse * 0.012) - 0.5));
      diffuseColor.rgb *= mix( 1.0, 0.82, seamMask * 0.55 * fw );
      focusRoughDelta += seamMask * 0.08 * fw;
    #endif
    #if ${puddleFlag} == 1
      if ( uFocusFx > 0.5 ) {
        float pNoise = focus_fbm2( vFocusWorldPos.xz * 0.085 + vec2( 2.1, -1.7 ) );
        float puddle = smoothstep( 0.55, 0.72, pNoise ) * smoothstep( 0.65, 0.95, focusNAbs.y );
        focusPuddleMask = puddle * clamp( fw, 0.0, 1.0 );
        diffuseColor.rgb *= mix( 1.0, 0.46, focusPuddleMask );
        float ripple = sin( vFocusWorldPos.x * 9.0 + uFocusTime * 2.4 ) * cos( vFocusWorldPos.z * 9.0 - uFocusTime * 1.9 );
        focusGradW = mix( focusGradW, vec3( ripple * 0.025, 0.0, -ripple * 0.025 ), focusPuddleMask * 0.85 );
      }
    #endif
  #elif ${modeId} == 1 || ${modeId} == 4
    // Rock / Volcanic basalt world-space triplanar geological strata & crevice roughness
    float strata = ${triFlag} == 1
      ? focus_triplanarFbm( vFocusWorldPos * vec3( 0.24, 0.65, 0.24 ), focusNAbs )
      : focus_fbm2( vFocusWorldPos.xz * 0.45 );
    float grit = focus_triplanarFbm( vFocusWorldPos * 2.4, focusNAbs );
    diffuseColor.rgb *= mix( 0.78, 1.18, strata * 0.62 + grit * 0.38 );
    focusRoughDelta += ( 0.5 - strata ) * 0.18 * fw;
    focusGradW = focus_triplanarGrad( vFocusWorldPos, focusNAbs, 1.45, 0.1 );
    focusNormalScale = 0.28 * fw;
    #if ${mossFlag} == 1
      float mossTop = smoothstep( 0.56, 0.88, normalize( vFocusWorldNormal ).y );
      float mossPatch = smoothstep( 0.42, 0.74, focus_fbm2( vFocusWorldPos.xz * 0.22 ) );
      float mossAmt = mossTop * mossPatch * clamp( fw, 0.0, 1.0 ) * 0.68;
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.20, 0.32, 0.14 ), mossAmt );
      focusRoughDelta += mossAmt * 0.12;
    #endif
    #if ${emberFlag} == 1
      if ( uFocusFx > 0.5 ) {
        float crackWave = abs( focus_triplanarFbm( vFocusWorldPos * 0.52, focusNAbs ) - 0.5 );
        float seam = 1.0 - smoothstep( 0.015, 0.075, crackWave );
        float pulse = 0.72 + 0.28 * sin( uFocusTime * 2.6 + vFocusWorldPos.z * 0.14 );
        float creviceBias = 1.0 - smoothstep( 0.35, 0.85, focusNAbs.y ) * 0.35;
        float glow = seam * pulse * creviceBias * clamp( fw, 0.0, 1.0 );
        focusEmissiveAdd += vec3( 1.25, 0.36, 0.04 ) * glow * 0.92;
      }
    #endif
  #elif ${modeId} == 2
    // Alpine meadow lush grass clumps + clover soil breakup
    float clump = focus_fbm2( vFocusWorldPos.xz * 0.32 );
    float blades = focus_noise2( vFocusWorldPos.xz * 6.5 );
    diffuseColor.rgb *= mix( 0.82, 1.16, clump * 0.55 + blades * 0.45 );
    focusRoughDelta += ( clump - 0.5 ) * 0.14 * fw;
    focusGradW = focus_triplanarGrad( vFocusWorldPos, focusNAbs, 2.2, 0.08 );
    focusNormalScale = 0.20 * fw;
  #elif ${modeId} == 3 || ${modeId} == 6
    // Brushed cyber steel / metal panel grain
    float grain = focus_noise2( vec2( vFocusWorldPos.x * 2.0 + vFocusWorldPos.z * 2.0, vFocusWorldPos.y * 16.0 ) );
    diffuseColor.rgb *= mix( 0.92, 1.08, grain );
    focusRoughDelta += ( grain - 0.5 ) * 0.16 * fw;
    focusGradW = focus_triplanarGrad( vFocusWorldPos, focusNAbs, 2.8, 0.07 );
    focusNormalScale = 0.12 * fw;
  #elif ${modeId} == 5
    // Glacier ice & snow sastrugi wind ripples + polished black-ice veins + crystal sparkle glints
    float drift = focus_fbm2( vFocusWorldPos.xz * 0.18 );
    float frost = focus_noise2( vFocusWorldPos.xz * 3.8 );
    diffuseColor.rgb *= mix( 0.93, 1.05, drift * 0.6 + frost * 0.4 );
    focusGradW = focus_triplanarGrad( vFocusWorldPos, focusNAbs, 1.75, 0.09 );
    focusNormalScale = 0.075 * fw;
    if ( uFocusFx > 0.5 ) {
      float icePatch = smoothstep( 0.60, 0.78, drift );
      focusRoughDelta -= icePatch * 0.42 * clamp( fw, 0.0, 1.0 );
    }
    #if ${glintFlag} == 1
      if ( uFocusFx > 0.5 ) {
        vec2 glintCell = floor( vFocusWorldPos.xz * 19.0 );
        float rndA = focus_hash21( glintCell );
        float rndB = focus_hash21( glintCell + vec2( 17.3, 9.2 ) );
        vec3 camDir = normalize( uFocusCenter - vFocusWorldPos );
        vec3 glintN = normalize( vec3( rndA - 0.5, 0.9, rndB - 0.5 ) );
        float spark = pow( max( dot( glintN, camDir ), 0.0 ), 44.0 ) * step( 0.78, rndA );
        float nearMask = 1.0 - smoothstep( uFocusInner * 0.45, uFocusInner, focusDist );
        focusEmissiveAdd += vec3( 0.85, 0.96, 1.12 ) * spark * nearMask * 0.65;
      }
    #endif
  #elif ${modeId} == 7
    // Weathered timber planks / furrowed tree bark grain
    float grainW = focus_noise2( vec2( vFocusWorldPos.x * 1.6, vFocusWorldPos.y * 8.5 + vFocusWorldPos.z * 6.5 ) );
    diffuseColor.rgb *= mix( 0.84, 1.14, grainW );
    focusRoughDelta += ( 0.5 - grainW ) * 0.16 * fw;
    focusGradW = focus_triplanarGrad( vFocusWorldPos, focusNAbs, 3.0, 0.06 );
    focusNormalScale = 0.22 * fw;
  #elif ${modeId} == 8
    // Realistic tree foliage needle / blossom cluster breakup + frosted snow caps
    float leafVar = focus_fbm2( vFocusWorldPos.xz * 1.8 + vFocusWorldPos.y * 1.2 );
    diffuseColor.rgb *= mix( 0.82, 1.18, leafVar );
    focusGradW = focus_triplanarGrad( vFocusWorldPos, focusNAbs, 3.4, 0.07 );
    focusNormalScale = 0.22 * fw;
    #if ${frostFlag} == 1
      float topFrost = smoothstep( 0.12, 0.72, normalize( vFocusWorldNormal ).y );
      float frostAmt = topFrost * smoothstep( 0.28, 0.75, leafVar ) * clamp( fw, 0.0, 1.0 );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.90, 0.96, 1.0 ), frostAmt * 0.82 );
      focusRoughDelta -= frostAmt * 0.28;
    #endif
  #elif ${modeId} == 9
    // Wind-rippled desert sand dunes & quartz grain shimmer
    float duneWave = sin( vFocusWorldPos.x * 1.9 + vFocusWorldPos.z * 0.65 + focus_fbm2( vFocusWorldPos.xz * 0.25 ) * 4.5 );
    float sandGrain = focus_noise2( vFocusWorldPos.xz * 12.0 );
    diffuseColor.rgb *= mix( 0.88, 1.12, duneWave * 0.25 + 0.5 + ( sandGrain - 0.5 ) * 0.35 );
    focusRoughDelta += ( sandGrain - 0.5 ) * 0.12 * fw;
    focusGradW = focus_triplanarGrad( vFocusWorldPos, focusNAbs, 2.6, 0.07 );
    focusNormalScale = 0.16 * fw;
  #elif ${modeId} == 10
    // Aerodynamic brushed titanium sky-deck plating & subtle wind sheen
    float plateSeam = 1.0 - smoothstep( 0.01, 0.03, abs( fract( vFocusWorldPos.z * 0.16 ) - 0.5 ) );
    float brush = focus_noise2( vec2( vFocusWorldPos.x * 4.0, vFocusWorldPos.z * 0.9 ) );
    diffuseColor.rgb *= mix( 0.94, 1.06, brush ) * ( 1.0 - plateSeam * 0.16 );
    focusRoughDelta += ( plateSeam * 0.14 - 0.06 ) * fw;
    focusGradW = focus_triplanarGrad( vFocusWorldPos, focusNAbs, 2.2, 0.04 );
    focusNormalScale = 0.05 * fw;
  #endif
  diffuseColor.rgb = mix(baseAlbedo, diffuseColor.rgb, min(fw, 1.0));
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
if ( focusW > 0.004 ) {
  roughnessFactor = clamp( roughnessFactor + focusRoughDelta, 0.05, 1.0 );
  if ( focusPuddleMask > 0.01 ) {
    roughnessFactor = mix( roughnessFactor, 0.065, focusPuddleMask );
  }
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if ( focusW > 0.004 && focusNormalScale > 0.001 ) {
  vec3 viewFocusGrad = ( viewMatrix * vec4( focusGradW, 0.0 ) ).xyz;
  viewFocusGrad -= normal * dot(normal, viewFocusGrad);
  normal = normalize( normal + viewFocusGrad * focusNormalScale );
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += focusEmissiveAdd;`,
      );
  };

  material.needsUpdate = true;
  return material;
}
