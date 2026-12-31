import assert from 'node:assert/strict';
import test from 'node:test';
import { CHARACTERS, WEAPONS } from './catalog';
import { TUTORIAL_DRILLS } from './tutorial';

test('Proving ground mock-race tutorial covers general mechanics, all 8 weapons, and all 8 abilities', () => {
  const mechanics = TUTORIAL_DRILLS.filter((d) => d.category === 'mechanics');
  const weapons = TUTORIAL_DRILLS.filter((d) => d.category === 'weapon');
  const abilities = TUTORIAL_DRILLS.filter((d) => d.category === 'ability');

  assert.equal(mechanics.length, 1);
  assert.equal(weapons.length, WEAPONS.length);
  assert.equal(abilities.length, CHARACTERS.length);
  assert.equal(TUTORIAL_DRILLS.length, 1 + WEAPONS.length + CHARACTERS.length);

  const weaponIds = new Set(weapons.map((d) => d.weaponId));
  for (const weapon of WEAPONS) {
    assert.equal(weaponIds.has(weapon.id), true, `Missing tutorial drill for weapon ${weapon.id}`);
  }

  const abilityIds = new Set(abilities.map((d) => d.abilityId));
  for (const char of CHARACTERS) {
    assert.equal(
      abilityIds.has(char.abilityId),
      true,
      `Missing tutorial drill for ability ${char.abilityId}`,
    );
  }

  const ids = new Set(TUTORIAL_DRILLS.map((d) => d.id));
  assert.equal(ids.size, TUTORIAL_DRILLS.length);
  TUTORIAL_DRILLS.forEach((drill, idx) => {
    assert.equal(drill.index, idx);
    assert.ok(drill.dwellSeconds > 0.5);
  });
});
