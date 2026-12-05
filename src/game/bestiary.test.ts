import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BESTIARY_ENTRIES,
  countDiscoveredFauna,
  createInitialBestiaryProgress,
  recordFaunaEncounter,
  recordFaunaKill,
} from './bestiary';

test('bestiary starts locked and unlocks idempotently on first encounter', () => {
  const initial = createInitialBestiaryProgress();
  assert.equal(countDiscoveredFauna(initial), 0);

  const first = recordFaunaEncounter(initial, 'stalker', 12.4);
  assert.equal(first.newlyUnlocked, true);
  assert.equal(first.nextProgress.stalker.discovered, true);
  assert.equal(first.nextProgress.stalker.firstSeenAt, 12);
  assert.equal(countDiscoveredFauna(first.nextProgress), 1);

  const second = recordFaunaEncounter(first.nextProgress, 'stalker', 25.0);
  assert.equal(second.newlyUnlocked, false);
  assert.equal(countDiscoveredFauna(second.nextProgress), 1);
});

test('recording kills discovers entry and increments kill count', () => {
  const initial = createInitialBestiaryProgress();
  const afterKill = recordFaunaKill(initial, 'brute', 44);
  assert.equal(afterKill.brute.discovered, true);
  assert.equal(afterKill.brute.kills, 1);
  assert.equal(countDiscoveredFauna(afterKill), 1);
  assert.equal(BESTIARY_ENTRIES.length, 10);
  assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === 'hunter'));
  assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === 'boss'));
  assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === 'cave_stalker'));
  assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === 'crystal_beetle'));
  assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === 'sky_skimmer'));
  assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === 'crag_raptor'));
});
