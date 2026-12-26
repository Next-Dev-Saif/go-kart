import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COMBAT_FEED_TTL_SEC,
  MAX_COMBAT_FEED_ITEMS,
  formatImpactVerb,
  formatWeaponOrAbilityLabel,
  pruneCombatFeed,
  pushCombatFeedItem,
  type CombatFeedItem,
} from './combatFeed';

test('formatWeaponOrAbilityLabel and formatImpactVerb return crisp Death Race labels', () => {
  assert.equal(formatWeaponOrAbilityLabel('rocket'), 'Homing Rocket');
  assert.equal(formatWeaponOrAbilityLabel('ramPlow', 'bram'), 'Dreadnought Wedge');
  assert.equal(formatWeaponOrAbilityLabel('gatling', 'kira'), 'Twin Hood Vulcan');
  assert.equal(formatWeaponOrAbilityLabel('lavaGeyser'), 'Lava Geyser');

  assert.equal(formatImpactVerb('rocket', 'hit'), 'FLIPPED');
  assert.equal(formatImpactVerb('ramPlow', 'hit'), 'CATAPULTED');
  assert.equal(formatImpactVerb('rocket', 'blocked'), 'SHIELDED');
  assert.equal(formatImpactVerb('gatling', 'phased'), 'PHASED');
});

test('pushCombatFeedItem keeps latest entries up to MAX_COMBAT_FEED_ITEMS and prunes expired', () => {
  let feed: CombatFeedItem[] = [];
  for (let i = 0; i < MAX_COMBAT_FEED_ITEMS + 3; i++) {
    feed = pushCombatFeedItem(feed, {
      id: `item-${i}`,
      attackerId: 'a',
      attackerName: 'Kira Vance',
      victimId: 'b',
      victimName: 'Niko Sol',
      source: 'rocket',
      outcome: 'hit',
      weaponLabel: 'Homing Rocket',
      verb: 'FLIPPED',
      tone: 'hit',
      involvesPlayer: true,
      expiresAt: i + COMBAT_FEED_TTL_SEC,
    });
  }

  assert.equal(feed.length, MAX_COMBAT_FEED_ITEMS);
  assert.equal(feed[0].id, `item-${MAX_COMBAT_FEED_ITEMS + 2}`);

  const remaining = pruneCombatFeed(feed, 4 + COMBAT_FEED_TTL_SEC);
  assert.equal(remaining.length, 2);
});
