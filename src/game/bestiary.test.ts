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
  assert.equal(BESTIARY_ENTRIES.length, 16);
  assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === 'hunter'));
  assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === 'boss'));
  assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === 'ultra'), 'the Gigantic Ultra has a bestiary entry');
  for (const kind of ['camper', 'vlogger', 'adventurer'] as const) {
    assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === kind), `the ${kind} has a bestiary entry`);
  }
  assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === 'cave_stalker'));
  assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === 'crystal_beetle'));
  assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === 'sky_skimmer'));
  assert.ok(BESTIARY_ENTRIES.some((e) => e.kind === 'crag_raptor'));
});

test('the living Site-501 residents have their own bestiary entries', () => {
  const dodo = BESTIARY_ENTRIES.find((e) => e.kind === 'dodo');
  const researcher = BESTIARY_ENTRIES.find((e) => e.kind === 'researcher');
  assert.ok(dodo, 'dodo entry exists');
  assert.ok(researcher, 'researcher entry exists');
  assert.match(dodo!.name, /Dodo/i);
  assert.match(researcher!.name, /Researcher/i);
  // Harmless: no real threat tier, and non-empty lore/tactics for the archive card.
  for (const entry of [dodo!, researcher!]) {
    assert.ok(['None', 'Harmless'].includes(entry.threatTier));
    assert.ok(entry.lore.length > 20);
    assert.ok(entry.tactics.length > 10);
    assert.ok(/^#[0-9a-f]{6}$/i.test(entry.accentColor));
  }
  // The initial map carries both kinds, so old saves merge cleanly over it.
  const initial = createInitialBestiaryProgress();
  assert.equal(initial.dodo.discovered, false);
  assert.equal(initial.researcher.discovered, false);
  assert.equal(initial.ultra.discovered, false);
  assert.equal(initial.camper.discovered, false);
  assert.equal(initial.vlogger.discovered, false);
  assert.equal(initial.adventurer.discovered, false);
  // Encountering and killing one records normally.
  const met = recordFaunaEncounter(initial, 'dodo', 30);
  assert.equal(met.newlyUnlocked, true);
  const killed = recordFaunaKill(met.nextProgress, 'researcher', 55);
  assert.equal(killed.researcher.kills, 1);
  assert.equal(countDiscoveredFauna(killed), 2);
});
