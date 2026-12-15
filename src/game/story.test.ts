import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHIVE_ENTRIES,
  ARCHIVE_TOTAL,
  PROLOGUE_PANELS,
  archiveComplete,
  archiveCompletion,
  ascensionEpilogue,
  getArchiveEntry,
  readArchiveEntry,
  sortedArchiveEntries,
} from './story';

const ALL_IDS = sortedArchiveEntries().map((entry) => entry.id);
const ALLOWED_ART = ['site', 'dodo', 'trial', 'tongues', 'breach', 'clutch'] as const;

test('archive holds seven well-formed entries with unique ids and orders 1..7', () => {
  assert.equal(ARCHIVE_ENTRIES.length, 7);
  assert.equal(ARCHIVE_TOTAL, 7);

  const ids = ARCHIVE_ENTRIES.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length, 'archive ids are unique');

  const orders = ARCHIVE_ENTRIES.map((entry) => entry.order).sort((a, b) => a - b);
  assert.deepEqual(orders, [1, 2, 3, 4, 5, 6, 7], 'order values are 1..7 with no gaps or duplicates');

  for (const entry of ARCHIVE_ENTRIES) {
    assert.ok(entry.title.trim().length > 0, `${entry.id} has a non-empty title`);
    assert.ok(entry.source.trim().length > 0, `${entry.id} has a non-empty source`);
    assert.ok(entry.body.length >= 1, `${entry.id} has at least one body paragraph`);
    assert.ok(
      entry.body.every((paragraph) => paragraph.trim().length > 0),
      `${entry.id} body paragraphs are all non-empty`
    );
  }
});

test('sortedArchiveEntries orders by order and getArchiveEntry resolves ids', () => {
  const sorted = sortedArchiveEntries();
  assert.deepEqual(
    sorted.map((entry) => entry.order),
    [1, 2, 3, 4, 5, 6, 7],
    'archive is returned in reading order'
  );
  assert.deepEqual(sorted, [...ARCHIVE_ENTRIES].sort((a, b) => a.order - b.order));

  for (const entry of ARCHIVE_ENTRIES) {
    assert.equal(getArchiveEntry(entry.id), entry, `getArchiveEntry finds ${entry.id}`);
  }
  assert.equal(getArchiveEntry('does-not-exist'), null);
  assert.equal(getArchiveEntry(''), null);
});

test('readArchiveEntry adds, keeps entry order, is idempotent and does not mutate its input', () => {
  const empty: string[] = [];
  const afterPrime = readArchiveEntry(empty, 'prime');
  assert.deepEqual(afterPrime, ['prime']);
  assert.deepEqual(empty, [], 'the input array is not mutated');

  const afterClutch = readArchiveEntry(afterPrime, 'clutch');
  assert.deepEqual(
    afterClutch,
    ['clutch', 'prime'],
    'reading prime then clutch yields entry order, not insertion order'
  );

  const readAll = ['recovery', 'breach', 'trial', 'specimen', 'mandate'].reduce(
    (read, id) => readArchiveEntry(read, id),
    afterClutch
  );
  assert.deepEqual(
    readAll,
    ['clutch', 'mandate', 'specimen', 'trial', 'breach', 'recovery', 'prime'],
    'all seven entries end up in archive order'
  );
  assert.deepEqual(readAll, ALL_IDS);

  const reread = readArchiveEntry(readAll, 'trial');
  assert.deepEqual(reread, readAll, 'reading an already-read entry changes nothing');
  assert.equal(reread.filter((id) => id === 'trial').length, 1, 'reading twice does not duplicate');

  // Existing entries are kept, not replaced; the input array stays untouched.
  const seeded = ['mandate', 'bogus'];
  const withTrial = readArchiveEntry(seeded, 'trial');
  assert.deepEqual(seeded, ['mandate', 'bogus'], 'input array is not mutated when adding');
  assert.ok(withTrial.includes('mandate'), 'previously read known ids are preserved');
  assert.ok(withTrial.includes('trial'), 'the newly read id is present');
  assert.ok(withTrial.includes('bogus'), 'other entries already in the list are preserved');
  assert.equal(withTrial.filter((id) => id === 'trial').length, 1);
});

test('archiveCompletion counts only known ids and archiveComplete requires all seven', () => {
  assert.deepEqual(archiveCompletion([]), { read: 0, total: 7 });
  assert.deepEqual(archiveCompletion(['mandate', 'unknown-log']), { read: 1, total: 7 });
  assert.deepEqual(archiveCompletion(ALL_IDS), { read: 7, total: 7 });

  assert.equal(archiveComplete([]), false);
  assert.equal(archiveComplete(ALL_IDS.slice(0, 6)), false, 'six of seven is not complete');
  assert.equal(
    archiveComplete([...ALL_IDS.slice(0, 6), 'not-an-entry']),
    false,
    'an unknown id does not stand in for the missing entry'
  );
  assert.equal(archiveComplete(ALL_IDS), true, 'all seven read is complete');
});

test('ascensionEpilogue returns a non-empty string that differs between partial and full reads', () => {
  const partial = ascensionEpilogue([]);
  const full = ascensionEpilogue(ALL_IDS);

  assert.equal(typeof partial, 'string');
  assert.equal(typeof full, 'string');
  assert.ok(partial.trim().length > 0, 'partial epilogue is non-empty');
  assert.ok(full.trim().length > 0, 'full epilogue is non-empty');
  assert.notEqual(full, partial, 'the full-archive text differs from the partial text');

  for (const text of [partial, full]) {
    assert.ok(
      text.includes('Glacial Matriarch') || text.includes('jungle'),
      'epilogue mentions the Glacial Matriarch or the jungle'
    );
  }

  assert.equal(ascensionEpilogue(ALL_IDS.slice(0, 3)), partial, 'a partial read keeps the partial epilogue');
  assert.equal(
    ascensionEpilogue([...ALL_IDS.slice(0, 6), 'unknown-log']),
    partial,
    'an unknown id does not trigger the full epilogue'
  );
  assert.equal(ascensionEpilogue(ALL_IDS), full);
});

test('prologue panels are complete, uniquely identified and run from Site-501 to the hand-off', () => {
  assert.ok(PROLOGUE_PANELS.length >= 5, 'prologue has at least five panels');
  assert.ok(Array.isArray(PROLOGUE_PANELS));

  const ids = PROLOGUE_PANELS.map((panel) => panel.id);
  assert.equal(new Set(ids).size, ids.length, 'panel ids are unique');

  for (const panel of PROLOGUE_PANELS) {
    assert.ok(panel.id.trim().length > 0, 'panel id is non-empty');
    assert.ok(panel.kicker.trim().length > 0, `${panel.id} kicker is non-empty`);
    assert.ok(panel.title.trim().length > 0, `${panel.id} title is non-empty`);
    assert.ok(panel.lines.length >= 1, `${panel.id} has at least one line`);
    assert.ok(
      panel.lines.some((line) => line.trim().length > 0),
      `${panel.id} has at least one non-empty line`
    );
    assert.ok(
      (ALLOWED_ART as readonly string[]).includes(panel.art),
      `${panel.id} art "${panel.art}" is one of the six allowed motifs`
    );
  }

  const first = PROLOGUE_PANELS[0];
  assert.match(first.kicker, /SITE-501/, 'first panel introduces Site-501');
  assert.match(first.title, /Project DODO/i, 'first panel introduces Project DODO');
  assert.equal(first.art, 'site', 'first panel uses the site illustration');

  const last = PROLOGUE_PANELS[PROLOGUE_PANELS.length - 1];
  const lastText = [last.kicker, last.title, ...last.lines].join('\n');
  assert.match(lastText, /jungle/i, 'last panel hands the jungle over to the player');
  assert.match(lastText, /Site-501/, 'last panel points the player at Site-501');
  assert.match(last.title, /Survive/i, 'last panel is the final hand-off ("Survive. Grow. Brood.")');
});
