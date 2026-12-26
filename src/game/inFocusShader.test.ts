import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  FOCUS_PRESETS,
  applyInFocusMaterial,
  computeFocusWeight,
  computePresetRadii,
  createFocusUniformState,
  updateFocusUniforms,
} from './inFocusShader';

test('computeFocusWeight smoothly transitions from 1 inside inner sphere to 0 outside outer sphere', () => {
  assert.equal(computeFocusWeight(0, 38, 74), 1);
  assert.equal(computeFocusWeight(38, 38, 74), 1);
  assert.equal(computeFocusWeight(56, 38, 74), 0.5);
  assert.equal(computeFocusWeight(74, 38, 74), 0);
  assert.equal(computeFocusWeight(180, 38, 74), 0);
  assert.ok(computeFocusWeight(48, 38, 74) > computeFocusWeight(64, 38, 74));
});

test('computePresetRadii scales by quality preset and extends forward focus at high speed', () => {
  const idleBalanced = computePresetRadii('balanced', 0);
  const fastBalanced = computePresetRadii('balanced', 220);
  const ultra = computePresetRadii('ultra', 0);
  const crisp = computePresetRadii('low', 220);

  assert.equal(idleBalanced.innerRadius, FOCUS_PRESETS.balanced.innerRadius);
  assert.ok(fastBalanced.outerRadius > idleBalanced.outerRadius);
  assert.ok(ultra.outerRadius > idleBalanced.outerRadius);
  assert.equal(crisp.outerRadius, FOCUS_PRESETS.low.outerRadius);
});

test('applyInFocusMaterial injects shader chunks, shares uniforms, and produces unique program cache keys', () => {
  const uniforms = createFocusUniformState('balanced');
  const asphalt = applyInFocusMaterial(new THREE.MeshPhysicalMaterial(), uniforms, {
    mode: 'asphalt',
    roadWear: true,
    puddles: true,
  });
  const volcano = applyInFocusMaterial(new THREE.MeshStandardMaterial(), uniforms, {
    mode: 'volcano',
    triplanar: true,
    emberCracks: true,
  });
  const ice = applyInFocusMaterial(new THREE.MeshStandardMaterial(), uniforms, {
    mode: 'ice',
    snowGlint: true,
  });

  assert.notEqual(asphalt.customProgramCacheKey(), volcano.customProgramCacheKey());
  assert.notEqual(volcano.customProgramCacheKey(), ice.customProgramCacheKey());

  const mockShader = {
    uniforms: {} as Record<string, THREE.IUniform>,
    vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}',
    fragmentShader:
      '#include <common>\nvoid main() {\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>\n}',
  };

  asphalt.onBeforeCompile(mockShader as never, {} as THREE.WebGLRenderer);
  assert.strictEqual(mockShader.uniforms.uFocusCenter, uniforms.uFocusCenter);
  assert.ok(mockShader.vertexShader.includes('vFocusWorldPos'));
  assert.ok(mockShader.vertexShader.includes('#ifdef USE_INSTANCING'));
  assert.ok(mockShader.fragmentShader.includes('focusPuddleMask'));
  assert.ok(mockShader.fragmentShader.includes('viewFocusGrad'));

  updateFocusUniforms(uniforms, new THREE.Vector3(12, 5, -90), 4.25, 190, 'ultra');
  assert.equal(uniforms.uFocusCenter.value.x, 12);
  assert.equal(uniforms.uFocusTime.value, 4.25);
  assert.equal(uniforms.uFocusFx.value, 1);
  assert.ok(uniforms.uFocusOuter.value >= FOCUS_PRESETS.ultra.outerRadius);

  asphalt.dispose();
  volcano.dispose();
  ice.dispose();
});
