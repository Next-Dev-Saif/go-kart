import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { applyInFocusMaterial, createFocusUniformState } from './inFocusShader';
import {
  computeFocusLodDistances,
  generateRoadsideSceneryPlacements,
  updateFocusSceneryLodTier,
} from './focusScenery';
import {
  generateCrowdAndBannerLayout,
  installFocusCrowdAndBanners,
} from './focusCrowdAndBanners';
import { MAP_IDS } from './maps';
import type { ProceduralTexturePack } from './textures';
import { ROAD_HALF_WIDTH, getTrackDistanceToCenterline } from './trackMath';

test('computeFocusLodDistances expands monotonically from Crisp to Ultra', () => {
  const crisp = computeFocusLodDistances('low');
  const balanced = computeFocusLodDistances('balanced');
  const ultra = computeFocusLodDistances('ultra');

  assert.ok(crisp.nearDist < balanced.nearDist && balanced.nearDist < ultra.nearDist);
  assert.ok(crisp.midDist < balanced.midDist && balanced.midDist < ultra.midDist);
  assert.ok(balanced.nearDist < balanced.midDist);
});

test('generateRoadsideSceneryPlacements creates trees and mountain cliffs clear of the road for all maps on the shared ridge course', () => {
  for (const mapId of MAP_IDS) {
    const layout = generateRoadsideSceneryPlacements(mapId, 1337, 32);
    assert.ok(layout.trees.length >= 150, `${mapId} should generate at least 150 trees`);
    assert.ok(layout.mountains.length >= 100, `${mapId} should generate at least 100 foreground cliffs`);

    for (const tree of layout.trees) {
      const { dist, sample } = getTrackDistanceToCenterline(tree.x, tree.z);
      assert.ok(dist >= ROAD_HALF_WIDTH + 10.2, `${mapId} tree overlapped roadbed (dist=${dist})`);
      assert.equal(sample.isBridge, false);
      assert.equal(sample.isTunnel, false);
      assert.ok(tree.zoneIdx >= 0 && tree.zoneIdx < 32);
    }

    for (const cliff of layout.mountains) {
      const { dist, sample } = getTrackDistanceToCenterline(cliff.x, cliff.z);
      assert.ok(dist >= ROAD_HALF_WIDTH + 13.5, `${mapId} cliff overlapped roadbed (dist=${dist})`);
      assert.equal(sample.isBridge, false);
      assert.equal(sample.isTunnel, false);
      assert.ok(cliff.zoneIdx >= 0 && cliff.zoneIdx < 32);
    }
  }
});

test('applyInFocusMaterial foliage mode compiles wind-sway vertex and frosted fragment hooks cleanly', () => {
  const uniforms = createFocusUniformState('balanced');
  const pine = applyInFocusMaterial(new THREE.MeshStandardMaterial(), uniforms, {
    mode: 'foliage',
    windSway: true,
    snowFrosted: true,
  });

  const mockShader = {
    uniforms: {} as Record<string, THREE.IUniform>,
    vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n#include <project_vertex>\n}',
    fragmentShader:
      '#include <common>\nvoid main() {\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>\n}',
  };

  pine.onBeforeCompile(mockShader as never, {} as THREE.WebGLRenderer);
  assert.ok(mockShader.vertexShader.includes('swayFocusW'));
  assert.ok(mockShader.fragmentShader.includes('topFrost'));
  pine.dispose();
});

test('generateCrowdAndBannerLayout places banners, across-road arches, and cheering crowds clear of road across all maps', () => {
  for (const mapId of MAP_IDS) {
    const layout = generateCrowdAndBannerLayout(mapId, 64);
    assert.ok(layout.banners.length >= 45, `${mapId} should place trackside banners along course`);
    assert.ok(layout.arches.length >= 8, `${mapId} should place overhead banner arches across road`);
    assert.ok(layout.spectators.length >= 200, `${mapId} should place cheering spectators along road edges`);

    const slotSet = new Set(layout.banners.map((b) => b.slotIndex));
    assert.ok(slotSet.has(0) && slotSet.has(1), `${mapId} should include Apex Ridge logo banners`);
    assert.ok(slotSet.size >= 8, `${mapId} should showcase character/kart banners`);

    for (const b of layout.banners) {
      assert.ok(Math.abs(b.lat) >= ROAD_HALF_WIDTH + 1.0, `${mapId} banner must clear roadbed`);
    }
    for (const sp of layout.spectators) {
      assert.ok(Math.abs(sp.lat) >= ROAD_HALF_WIDTH + 1.2, `${mapId} spectator must clear roadbed`);
    }
  }
});

test('installFocusCrowdAndBanners gates all zones inside Focus-Sphere LODs and scales with quality presets', () => {
  const dummyTex = new THREE.Texture();
  const textures = new Proxy({}, { get: () => dummyTex }) as ProceduralTexturePack;
  const root = new THREE.Group();
  const uniforms = createFocusUniformState('balanced');

  const installed = installFocusCrowdAndBanners(root, 'pinecrest', textures, uniforms, 'balanced');
  try {
    assert.ok(installed.handles.length >= 16);
    const balancedDist = installed.handles[0].lod.levels[1].distance;
    assert.equal(installed.handles[0].lod.levels.length, 2);
    assert.equal(installed.handles[0].lod.levels[1].object.children.length, 0, 'Far LOD level must be empty to prevent off-focus rendering');

    updateFocusSceneryLodTier(installed.handles, 'low');
    const lowDist = installed.handles[0].lod.levels[1].distance;
    updateFocusSceneryLodTier(installed.handles, 'ultra');
    const ultraDist = installed.handles[0].lod.levels[1].distance;

    assert.ok(lowDist < balancedDist && balancedDist < ultraDist);
  } finally {
    installed.dispose();
    dummyTex.dispose();
  }
});
