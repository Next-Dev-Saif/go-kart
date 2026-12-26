import test from 'node:test';
import assert from 'node:assert/strict';
import { createDischarge, createShield, electricArcStreaks, impactStreaks } from './combatVisuals';

const track = <T>(asset: T) => asset;

test('shield fades on expiry and separates only on an absorbed hit', () => {
  const field = createShield(track);
  const { uniforms } = field.mesh.material;
  field.update(1, 0, 1, false);
  assert.ok(field.mesh.visible);
  field.update(.05, 0, 1.95, false);
  assert.ok(uniforms.strength.value < 1);
  field.update(0, 0, 2, false);
  assert.ok(!field.mesh.visible);
  field.update(1, 0, 3, false);
  field.update(0, .18, 3.1, false);
  field.update(0, .09, 3.19, false);
  assert.ok(field.mesh.visible && uniforms.fracture.value > 0);
  field.update(0, 0, 3.31, false);
  assert.ok(!field.mesh.visible);
  field.update(1, 0, 0, true);
  assert.equal(uniforms.fracture.value, 0);
  assert.equal(uniforms.strength.value, 1);
});

test('electrical branches expand and fade without rebuilding geometry', () => {
  const arc = createDischarge(track);
  const geometry = arc.mesh.geometry;
  arc.update(.78, false);
  const initial = arc.mesh.scale.x;
  arc.update(.05, false);
  assert.ok(arc.mesh.scale.x > initial);
  assert.ok(arc.mesh.material.opacity < .2);
  arc.update(0, false);
  assert.equal(arc.mesh.visible, false);
  assert.equal(arc.mesh.geometry, geometry);
  for (const geo of [geometry, impactStreaks(), electricArcStreaks(), createShield(track).mesh.geometry]) {
    geo.computeBoundingSphere();
    assert.ok(Number.isFinite(geo.boundingSphere!.radius) && geo.boundingSphere!.radius > 0);
  }
});
