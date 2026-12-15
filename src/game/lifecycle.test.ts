import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COCOON_DAMAGE_REDUCTION,
  COCOON_SECONDS,
  EGG_HATCH_MIN_SECONDS,
  EGG_HATCH_PROMPT_SECONDS,
  EGG_HATCH_SECONDS,
  FACEHUGGER_CHOICE_BIOMASS,
  GESTATION_BONUS_BIOMASS,
  GESTATION_SECONDS,
  LATCHING_STAGES,
  LIFE_STAGES,
  LIFE_STAGE_ORDER,
  STAGE_FORMS,
  formsForStage,
  getLifeStageDef,
  getStageForm,
  isLaterStage,
  lifeStageIndex,
  lineageFormFor,
  nextLifeStage,
  stageCanUse,
  stageChoosesOnEntry,
  stageForBiomass,
  stageHasForms,
  stageProgress,
} from './lifecycle';
import type { LifeStage, StageAbility, StageFormDef, StageFormId } from './lifecycle';
import type { AffinityPath } from './evolution';

/** Canonical order for comparing ability sets. */
const ALL_ABILITIES: StageAbility[] = [
  'move',
  'slash',
  'breath',
  'acid',
  'roar',
  'leap',
  'latch',
  'layEggs',
  'buildNest',
  'switchView',
];

/** The ability set a stage actually exposes, as a Set. */
const abilitySet = (stage: LifeStage): Set<StageAbility> =>
  new Set(ALL_ABILITIES.filter((ability) => stageCanUse(stage, ability)));

/** Compare the stage's ability set against an expected list, order-independent. */
const assertAbilitySet = (stage: LifeStage, expected: StageAbility[]) => {
  const actual = abilitySet(stage);
  const wanted = new Set<StageAbility>(expected);
  assert.deepEqual(
    [...actual].sort(),
    [...wanted].sort(),
    `${stage} abilities: expected [${[...wanted].join(', ')}], got [${[...actual].join(', ')}]`
  );
  assert.equal(actual.size, wanted.size, `${stage} ability count`);
};

const stageIndex = (stage: LifeStage): number => LIFE_STAGE_ORDER.indexOf(stage);

test('LIFE_STAGE_ORDER is the seven-stage alien ladder and every def matches its key', () => {
  assert.deepEqual(LIFE_STAGE_ORDER, [
    'egg',
    'facehugger',
    'cocoon',
    'nymph',
    'juvenile',
    'matriarch',
    'apex',
  ]);
  assert.equal(new Set(LIFE_STAGE_ORDER).size, LIFE_STAGE_ORDER.length, 'no duplicate stages');

  LIFE_STAGE_ORDER.forEach((stage, index) => {
    const def = LIFE_STAGES[stage];
    assert.ok(def, `LIFE_STAGES must have an entry for ${stage}`);
    assert.equal(def.id, stage, `${stage} def must carry its own id`);
    assert.equal(getLifeStageDef(stage), def);
    assert.equal(lifeStageIndex(stage), index, `${stage} index`);
  });
});

test('lifeStageIndex and isLaterStage agree with the ladder, including at the ends', () => {
  for (let i = 0; i < LIFE_STAGE_ORDER.length; i++) {
    for (let j = 0; j < LIFE_STAGE_ORDER.length; j++) {
      assert.equal(
        isLaterStage(LIFE_STAGE_ORDER[j], LIFE_STAGE_ORDER[i]),
        j > i,
        `${LIFE_STAGE_ORDER[j]} later-than ${LIFE_STAGE_ORDER[i]} should be ${j > i}`
      );
    }
  }
  assert.equal(isLaterStage('facehugger', 'facehugger'), false, 'a stage is not later than itself');
  assert.equal(isLaterStage('apex', 'egg'), true);
  assert.equal(isLaterStage('egg', 'apex'), false, 'the egg is never later than apex');
  assert.equal(lifeStageIndex('egg'), 0);
  assert.equal(lifeStageIndex('apex'), LIFE_STAGE_ORDER.length - 1);
});

test('nextLifeStage walks the whole ladder and returns null at apex', () => {
  assert.equal(nextLifeStage('egg'), 'facehugger');
  assert.equal(nextLifeStage('facehugger'), 'cocoon');
  assert.equal(nextLifeStage('cocoon'), 'nymph');
  assert.equal(nextLifeStage('nymph'), 'juvenile');
  assert.equal(nextLifeStage('juvenile'), 'matriarch');
  assert.equal(nextLifeStage('matriarch'), 'apex');
  assert.equal(nextLifeStage('apex'), null);

  // Walking from the egg visits every stage exactly once and terminates.
  const walked: LifeStage[] = ['egg'];
  let cursor: LifeStage | null = 'egg';
  while (cursor !== null) {
    cursor = nextLifeStage(cursor);
    if (cursor !== null) walked.push(cursor);
  }
  assert.deepEqual(walked, LIFE_STAGE_ORDER);
});

test('stageForBiomass maps earned biomass onto the growth thresholds', () => {
  assert.equal(stageForBiomass(0, false), 'facehugger');
  assert.equal(stageForBiomass(19.999, false), 'facehugger');
  assert.equal(stageForBiomass(20, false), 'nymph');
  assert.equal(stageForBiomass(59.999, false), 'nymph');
  assert.equal(stageForBiomass(60, false), 'juvenile');
  assert.equal(stageForBiomass(129.999, false), 'juvenile');
  assert.equal(stageForBiomass(130, false), 'matriarch');
  assert.equal(stageForBiomass(10_000, false), 'matriarch');
});

test('stageForBiomass never returns the egg or the cocoon', () => {
  const sweep = [
    -1_000_000, -250, -1, 0, 1, 19.999, 20, 21, 59.999, 60, 61, 129.999, 130, 131, 400, 1e6,
    Number.NaN, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY,
  ];
  for (const earned of sweep) {
    for (const apexReached of [false, true]) {
      const stage = stageForBiomass(earned, apexReached);
      assert.notEqual(stage, 'egg', `earned=${earned} must not produce the egg`);
      assert.notEqual(stage, 'cocoon', `earned=${earned} must not produce the cocoon`);
    }
  }
});

test('stageForBiomass: apexReached wins, and degenerate earned values mean a fresh facehugger', () => {
  for (const earned of [
    -1,
    0,
    19,
    20,
    60,
    129.9,
    130,
    5000,
    Number.NaN,
    Number.POSITIVE_INFINITY,
  ]) {
    assert.equal(stageForBiomass(earned, true), 'apex', `apexReached wins at earned=${earned}`);
  }

  for (const earned of [0, -0, -1, -250, Number.NaN, Number.NEGATIVE_INFINITY]) {
    assert.equal(stageForBiomass(earned, false), 'facehugger', `earned=${earned}`);
  }
  // Infinity means "earned without limit": fully grown, but not committed to a lineage.
  assert.equal(stageForBiomass(Number.POSITIVE_INFINITY, false), 'matriarch');
});

test('growth is monotonic with biomass and visits the ladder in order', () => {
  const distinct: LifeStage[] = [];
  let previousIndex = -1;

  for (let earned = -50; earned <= 400; earned += 0.5) {
    const stage = stageForBiomass(earned, false);
    const index = stageIndex(stage);
    assert.ok(index >= 0, `${stage} must be a known stage`);
    assert.ok(index > 0, `earned=${earned} produced the egg`);
    assert.ok(
      index >= previousIndex,
      `earned=${earned} went backwards from ${LIFE_STAGE_ORDER[previousIndex]} to ${stage}`
    );
    previousIndex = index;

    if (distinct[distinct.length - 1] !== stage) distinct.push(stage);
  }

  assert.deepEqual(distinct, ['facehugger', 'nymph', 'juvenile', 'matriarch']);
});

test('each stage exposes exactly its intended ability set', () => {
  assertAbilitySet('egg', []);
  assertAbilitySet('facehugger', ['move', 'slash', 'latch']);
  assertAbilitySet('cocoon', ['layEggs']);
  assertAbilitySet('nymph', ['move', 'slash', 'acid', 'layEggs']);
  assertAbilitySet('juvenile', ['move', 'slash', 'breath', 'acid', 'layEggs', 'switchView']);
  assertAbilitySet('matriarch', [
    'move',
    'slash',
    'breath',
    'acid',
    'roar',
    'leap',
    'layEggs',
    'buildNest',
    'switchView',
  ]);
  assertAbilitySet('apex', [
    'move',
    'slash',
    'breath',
    'acid',
    'roar',
    'leap',
    'layEggs',
    'buildNest',
    'switchView',
  ]);

  // Compare the whole boolean record too, so an extra/mistyped ability key fails loudly.
  const expected: Record<LifeStage, StageAbility[]> = {
    egg: [],
    facehugger: ['move', 'slash', 'latch'],
    cocoon: ['layEggs'],
    nymph: ['move', 'slash', 'acid', 'layEggs'],
    juvenile: ['move', 'slash', 'breath', 'acid', 'layEggs', 'switchView'],
    matriarch: [
      'move',
      'slash',
      'breath',
      'acid',
      'roar',
      'leap',
      'layEggs',
      'buildNest',
      'switchView',
    ],
    apex: [
      'move',
      'slash',
      'breath',
      'acid',
      'roar',
      'leap',
      'layEggs',
      'buildNest',
      'switchView',
    ],
  };
  for (const stage of LIFE_STAGE_ORDER) {
    const expectedRecord = Object.fromEntries(
      ALL_ABILITIES.map((ability) => [ability, expected[stage].includes(ability)])
    ) as Record<StageAbility, boolean>;
    assert.deepEqual(getLifeStageDef(stage).abilities, expectedRecord, `${stage} ability record`);
  }

  // The egg is inert: not even movement.
  for (const ability of ALL_ABILITIES) {
    assert.equal(stageCanUse('egg', ability), false, `the egg must not have ${ability}`);
  }
});

test('the acid gland is a real milestone: it arrives with the nymph and is never lost', () => {
  assert.equal(stageCanUse('egg', 'acid'), false);
  assert.equal(stageCanUse('facehugger', 'acid'), false);
  assert.equal(stageCanUse('cocoon', 'acid'), false);

  let unlocked = false;
  for (const stage of LIFE_STAGE_ORDER) {
    const has = stageCanUse(stage, 'acid');
    if (has) unlocked = true;
    if (unlocked) {
      assert.equal(has, true, `acid is lost again at ${stage}`);
    }
  }
  assert.equal(unlocked, true);

  // Everything from the nymph onward has it, and it appears exactly at the nymph.
  assert.deepEqual(
    LIFE_STAGE_ORDER.filter((stage) => stageCanUse(stage, 'acid')),
    ['nymph', 'juvenile', 'matriarch', 'apex']
  );
});

test('lay-eggs is unlocked by the cocoon brood clutch and returns for the adults', () => {
  assert.equal(stageCanUse('egg', 'layEggs'), false);
  assert.equal(stageCanUse('facehugger', 'layEggs'), false);
  assert.equal(stageCanUse('cocoon', 'layEggs'), true, 'the cocoon lays the brood clutch');
  // Once the clutch is unlocked it never goes away again.
  assert.equal(stageCanUse('nymph', 'layEggs'), true, 'the nymph keeps the clutch');
  assert.equal(stageCanUse('juvenile', 'layEggs'), true, 'the juvenile keeps the clutch');
  for (const stage of ['matriarch', 'apex'] as LifeStage[]) {
    assert.equal(stageCanUse(stage, 'layEggs'), true, `${stage} must keep layEggs`);
  }
  assert.deepEqual(
    LIFE_STAGE_ORDER.filter((stage) => stageCanUse(stage, 'layEggs')),
    ['cocoon', 'nymph', 'juvenile', 'matriarch', 'apex']
  );
});

test('latch is facehugger-only and LATCHING_STAGES is exactly the facehugger', () => {
  assert.deepEqual(LATCHING_STAGES, ['facehugger']);
  for (const stage of LIFE_STAGE_ORDER) {
    assert.equal(
      stageCanUse(stage, 'latch'),
      stage === 'facehugger',
      `${stage} latch must be facehugger-only`
    );
    assert.equal(
      stageCanUse(stage, 'latch'),
      LATCHING_STAGES.includes(stage),
      `${stage} latch must agree with LATCHING_STAGES`
    );
  }
});

test('abilities are never lost as the player grows, except latch and the sealed cocoon', () => {
  // The cocoon is a sealed pupa that suspends the facehugger's actives for one beat; the nymph
  // comes out with them again. Retention is therefore checked along the ladder without it.
  const openStages = LIFE_STAGE_ORDER.filter((stage) => stage !== 'cocoon');
  for (const ability of ALL_ABILITIES) {
    if (ability === 'latch') continue;
    let unlocked = false;
    for (const stage of openStages) {
      const has = stageCanUse(stage, ability);
      if (has) unlocked = true;
      if (unlocked) {
        assert.equal(has, true, `${ability} is lost at ${stage}`);
      }
    }
  }

  // Latch is the one larval trait that is dropped permanently: the facehugger only.
  const latching = LIFE_STAGE_ORDER.filter((stage) => stageCanUse(stage, 'latch'));
  assert.deepEqual(latching, ['facehugger'], 'latch must never be regained after the facehugger');
  for (const stage of LIFE_STAGE_ORDER.slice(LIFE_STAGE_ORDER.indexOf('facehugger') + 1)) {
    assert.equal(stageCanUse(stage, 'latch'), false, `${stage} must not be able to latch`);
  }

  // The cocoon suspends movement and the claw, and nothing else; they return with the nymph.
  for (const ability of ALL_ABILITIES) {
    assert.equal(
      stageCanUse('cocoon', ability),
      ability === 'layEggs',
      `cocoon must only layEggs (${ability})`
    );
  }
  for (const ability of ['move', 'slash'] as StageAbility[]) {
    assert.equal(stageCanUse('facehugger', ability), true);
    assert.equal(stageCanUse('cocoon', ability), false, `the sealed cocoon cannot ${ability}`);
    assert.equal(stageCanUse('nymph', ability), true, `the nymph must regain ${ability}`);
  }
});

test('body size grows strictly up to the matriarch, which apex matches', () => {
  const growing: LifeStage[] = ['egg', 'facehugger', 'cocoon', 'nymph', 'juvenile', 'matriarch'];
  for (let i = 1; i < growing.length; i++) {
    const previous = getLifeStageDef(growing[i - 1]);
    const current = getLifeStageDef(growing[i]);
    assert.ok(
      current.radiusScale > previous.radiusScale,
      `${current.id} (${current.radiusScale}) must be bigger than ${previous.id} (${previous.radiusScale})`
    );
    assert.ok(current.radiusScale > 0, `${current.id} radiusScale must be positive`);
  }
  assert.equal(getLifeStageDef('matriarch').radiusScale, 1);
  assert.equal(getLifeStageDef('apex').radiusScale, 1, 'apex takes the adult form');
});

test('the egg and cocoon cannot move, and no stage out-tanks the matriarch', () => {
  assert.equal(getLifeStageDef('egg').speedScale, 0, 'the egg cannot crawl away');
  assert.equal(getLifeStageDef('cocoon').speedScale, 0, 'the cocoon is a resting stage');
  for (const stage of ['facehugger', 'nymph', 'juvenile', 'matriarch', 'apex'] as LifeStage[]) {
    assert.ok(getLifeStageDef(stage).speedScale > 0, `${stage} must be able to move`);
  }

  const matriarchHp = getLifeStageDef('matriarch').hpBase;
  for (const stage of LIFE_STAGE_ORDER) {
    const hp = getLifeStageDef(stage).hpBase;
    assert.ok(hp > 0, `${stage} must have positive hpBase`);
    assert.ok(hp <= matriarchHp, `${stage} hpBase ${hp} exceeds matriarch ${matriarchHp}`);
  }
});

test('eye height is positive and rises with the body, apex matching the matriarch', () => {
  const rising: LifeStage[] = ['egg', 'facehugger', 'cocoon', 'nymph', 'juvenile', 'matriarch'];
  for (const stage of LIFE_STAGE_ORDER) {
    assert.ok(getLifeStageDef(stage).eyeHeight > 0, `${stage} eyeHeight must be positive`);
  }
  for (let i = 1; i < rising.length; i++) {
    const previous = getLifeStageDef(rising[i - 1]);
    const current = getLifeStageDef(rising[i]);
    assert.ok(
      current.eyeHeight > previous.eyeHeight,
      `${current.id} (${current.eyeHeight}) must look from higher than ${previous.id} (${previous.eyeHeight})`
    );
  }
  assert.equal(
    getLifeStageDef('apex').eyeHeight,
    getLifeStageDef('matriarch').eyeHeight,
    'apex is the same body as the matriarch'
  );
});

test('stageProgress runs the larval bars from 0 to 20, then 20 to 60, then 60 to 130', () => {
  assert.deepEqual(stageProgress(0, 'facehugger'), { current: 0, next: 20, ratio: 0 });
  assert.equal(stageProgress(10, 'facehugger').ratio, 0.5);
  assert.equal(stageProgress(20, 'facehugger').ratio, 1);
  assert.equal(stageProgress(0, 'facehugger').next, getLifeStageDef('facehugger').growAtBiomass);

  assert.deepEqual(stageProgress(20, 'nymph'), { current: 20, next: 60, ratio: 0 });
  assert.equal(stageProgress(40, 'nymph').ratio, 0.5);
  assert.equal(stageProgress(60, 'nymph').ratio, 1);
  assert.equal(stageProgress(20, 'nymph').next, getLifeStageDef('nymph').growAtBiomass);

  assert.deepEqual(stageProgress(60, 'juvenile'), { current: 60, next: 130, ratio: 0 });
  assert.equal(stageProgress(95, 'juvenile').ratio, 0.5);
  assert.equal(stageProgress(130, 'juvenile').ratio, 1);
  assert.equal(stageProgress(60, 'juvenile').next, getLifeStageDef('juvenile').growAtBiomass);

  // The ratio is clamped, never negative or over one, around each bar.
  assert.equal(stageProgress(-40, 'facehugger').ratio, 0, 'below the opening threshold clamps low');
  assert.equal(stageProgress(400, 'facehugger').ratio, 1, 'above the threshold clamps high');
  assert.equal(stageProgress(10, 'nymph').ratio, 0);
  assert.equal(stageProgress(200, 'nymph').ratio, 1);
  assert.equal(stageProgress(10, 'juvenile').ratio, 0);
  assert.equal(stageProgress(400, 'juvenile').ratio, 1);
});

test('stageProgress reports a full, nextless bar when growth is not biomass-driven', () => {
  for (const stage of ['cocoon', 'matriarch', 'apex'] as LifeStage[]) {
    const progress = stageProgress(999, stage);
    assert.equal(progress.ratio, 1, `${stage} has no biomass bar to fill`);
    assert.equal(progress.next, null, `${stage} has no next threshold`);
    assert.equal(progress.current, 999, `${stage} reports the earned biomass it was given`);
    assert.equal(getLifeStageDef(stage).growAtBiomass, null, `${stage} grows by other means`);
  }
});

test('stageProgress opens every stage at its declared startsAtBiomass', () => {
  for (const stage of LIFE_STAGE_ORDER) {
    const def = getLifeStageDef(stage);
    assert.equal(def.startsAtBiomass >= 0, true, `${stage} startsAtBiomass must not be negative`);

    const progress = stageProgress(def.startsAtBiomass, stage);
    if (def.growAtBiomass === null) {
      assert.equal(progress.ratio, 1, `${stage} starts full because it cannot grow by biomass`);
      assert.equal(progress.next, null, `${stage} has no next threshold`);
    } else {
      assert.ok(
        def.growAtBiomass > def.startsAtBiomass,
        `${stage} must grow beyond the biomass it starts at`
      );
      assert.equal(progress.ratio, 0, `${stage} opens an empty bar`);
      assert.equal(progress.next, def.growAtBiomass);
    }
  }
});

test('gestation is a short hold that pays a biomass bonus', () => {
  assert.ok(GESTATION_SECONDS > 0, 'the facehugger must hold its host for a moment');
  assert.ok(GESTATION_SECONDS <= 15, `${GESTATION_SECONDS}s is not a short hold`);
  assert.ok(GESTATION_BONUS_BIOMASS > 0, 'a gestation burst must pay extra biomass');
});

test('the cocoon beat is short and tough, and the egg cannot be hatched in one press', () => {
  assert.ok(COCOON_SECONDS > 0, 'the pupation must take time');
  assert.ok(COCOON_SECONDS <= 10, `${COCOON_SECONDS}s is not a short beat`);
  assert.ok(COCOON_DAMAGE_REDUCTION > 0, 'the cocoon shell must actually reduce damage');
  assert.ok(
    COCOON_DAMAGE_REDUCTION < 1,
    `${COCOON_DAMAGE_REDUCTION} would be immunity, not a reduction`
  );

  assert.ok(EGG_HATCH_MIN_SECONDS > 0, 'the hatch always takes a beat');
  assert.ok(
    EGG_HATCH_MIN_SECONDS < EGG_HATCH_SECONDS,
    `${EGG_HATCH_MIN_SECONDS}s min must be under the ${EGG_HATCH_SECONDS}s natural hatch`
  );
  assert.ok(EGG_HATCH_PROMPT_SECONDS > 0, 'a press must actually help');
  assert.ok(EGG_HATCH_PROMPT_SECONDS <= 1, `${EGG_HATCH_PROMPT_SECONDS}s is not a tiny nudge`);
  assert.ok(
    EGG_HATCH_PROMPT_SECONDS < EGG_HATCH_MIN_SECONDS,
    `one press (${EGG_HATCH_PROMPT_SECONDS}s) must not cover the minimum (${EGG_HATCH_MIN_SECONDS}s)`
  );
  assert.ok(
    EGG_HATCH_SECONDS - EGG_HATCH_PROMPT_SECONDS >= EGG_HATCH_MIN_SECONDS,
    'even the second press leaves the egg unhatched'
  );
});

// ---------------------------------------------------------------------------
// Selection-based evolution: the forms offered at the larval choice moments.
// ---------------------------------------------------------------------------

const FORM_IDS = Object.keys(STAGE_FORMS) as StageFormId[];
const AFFINITY_PATHS: AffinityPath[] = ['thermal', 'mobility', 'brood'];
const sortedIds = (forms: StageFormDef[]): string[] => forms.map((form) => form.id).sort();

/** Read a form number that must be present, failing loudly when a form forgot to set it. */
const requireFormNumber = (value: number | undefined, label: string): number => {
  assert.equal(typeof value, 'number', `${label} must be set`);
  assert.ok(Number.isFinite(value as number), `${label} must be finite`);
  return value as number;
};

test('exactly seven stage forms exist and formsForStage files them under the right stage', () => {
  assert.equal(FORM_IDS.length, 7, 'there are exactly seven stage forms');
  assert.equal(Object.keys(STAGE_FORMS).length, 7);

  // Only the three choice moments carry forms; every other stage offers none.
  const expected: Partial<Record<LifeStage, number>> = { facehugger: 2, cocoon: 2, nymph: 3 };
  for (const stage of LIFE_STAGE_ORDER) {
    const forms = formsForStage(stage);
    assert.equal(forms.length, expected[stage] ?? 0, `${stage} must offer ${expected[stage] ?? 0} forms`);
    assert.equal(stageHasForms(stage), forms.length > 0, `${stage} stageHasForms must agree with formsForStage`);
    for (const form of forms) {
      assert.equal(form.stage, stage, `${form.id} is filed under the wrong stage`);
    }
  }

  assert.deepEqual(sortedIds(formsForStage('facehugger')), ['clasper', 'skitter']);
  assert.deepEqual(sortedIds(formsForStage('cocoon')), ['brood_sac', 'iron_sac']);
  assert.deepEqual(sortedIds(formsForStage('nymph')), ['brood_nymph', 'pyre_nymph', 'stalker_nymph']);

  for (const stage of ['egg', 'juvenile', 'matriarch', 'apex'] as LifeStage[]) {
    assert.deepEqual(formsForStage(stage), [], `${stage} is not a choice moment`);
    assert.equal(stageHasForms(stage), false, `${stage} must not expose a choice`);
  }
});

test('every stage form is well-formed, filed under its own id, and actually changes something', () => {
  for (const [key, form] of Object.entries(STAGE_FORMS) as [StageFormId, StageFormDef][]) {
    assert.equal(form.id, key, `${key} must carry its own id`);
    assert.equal(getStageForm(key), form, `getStageForm('${key}')`);
    assert.ok(FORM_IDS.includes(key));
    assert.ok(LIFE_STAGE_ORDER.includes(form.stage), `${key} filed under unknown stage ${form.stage}`);
    assert.ok(formsForStage(form.stage).includes(form), `${key} must appear in formsForStage('${form.stage}')`);
    assert.ok(form.name.trim().length > 0, `${key} must be named`);
    assert.ok(form.blurb.trim().length > 0, `${key} must have a blurb`);

    // A form that changed neither stats nor a passive would be a no-op choice: a bug.
    const effectCount = Object.keys(form.statMods).length + Object.keys(form.passive).length;
    assert.ok(effectCount > 0, `${key} must have at least one statMod or passive`);
    assert.ok(AFFINITY_PATHS.includes(form.recommends), `${key} recommends an unknown lineage`);
    for (const [path, bias] of Object.entries(form.affinityBias)) {
      assert.ok(AFFINITY_PATHS.includes(path as AffinityPath), `${key} biases an unknown lineage ${path}`);
      assert.ok(requireFormNumber(bias, `${key}.affinityBias.${path}`) > 0, `${key} affinity bias must be positive`);
    }
  }
});

test('the choice opens on entry only at the cocoon and the nymph', () => {
  // The facehugger choice is biomass-triggered mid-stage, so it does not open on entry.
  assert.equal(stageChoosesOnEntry('cocoon'), true);
  assert.equal(stageChoosesOnEntry('nymph'), true);
  for (const stage of ['egg', 'facehugger', 'juvenile', 'matriarch', 'apex'] as LifeStage[]) {
    assert.equal(stageChoosesOnEntry(stage), false, `${stage} must not open a choice on entry`);
  }
  assert.equal(stageChoosesOnEntry('facehugger'), false);
});

test('lineageFormFor maps each lineage to exactly one nymph form carrying that lineage', () => {
  const matched: StageFormDef[] = [];
  for (const path of AFFINITY_PATHS) {
    const form = lineageFormFor(path);
    assert.ok(form, `lineageFormFor('${path}') must return a form`);
    assert.equal(form.stage, 'nymph', `lineageFormFor('${path}') must be a nymph form`);
    assert.equal(form.lineage, path, `lineageFormFor('${path}') must carry the path`);
    matched.push(form);
  }

  // One per path, no duplicates: a path never gets two forms and a form never serves two paths.
  assert.equal(new Set(matched).size, 3, 'each path must map to a distinct form');
  assert.equal(new Set(matched.map((form) => form.id)).size, 3);

  const lineageForms = formsForStage('nymph').filter((form) => form.lineage !== undefined);
  assert.equal(lineageForms.length, 3, 'all three nymph forms commit a lineage');
  for (const form of lineageForms) {
    const path = form.lineage as AffinityPath;
    assert.ok(AFFINITY_PATHS.includes(path), `${form.id} commits an unknown lineage`);
    assert.equal(lineageFormFor(path), form, `${form.id} must be the form for ${path}`);
  }
});

test('the three nymph forms cover distinct lineages and recommend distinct paths', () => {
  const nymphs = formsForStage('nymph');
  assert.equal(nymphs.length, 3);

  const lineages = nymphs.map((form) => form.lineage);
  assert.deepEqual(
    lineages.filter((lineage) => lineage !== undefined).length,
    3,
    'every nymph form must commit a lineage'
  );
  assert.equal(new Set(lineages).size, 3, 'nymph lineages must be distinct');
  assert.deepEqual(new Set(nymphs.map((form) => form.recommends)), new Set(AFFINITY_PATHS));

  for (const form of Object.values(STAGE_FORMS)) {
    assert.ok(AFFINITY_PATHS.includes(form.recommends), `${form.id}.recommends must be a real path`);
  }
});

test('form stats keep the trade-offs: clasper slower, iron shell tough, brood lays more', () => {
  for (const form of Object.values(STAGE_FORMS)) {
    for (const [stat, value] of Object.entries(form.statMods)) {
      assert.equal(typeof value, 'number', `${form.id}.${stat} must be a number`);
      assert.ok(Number.isFinite(value), `${form.id}.${stat} must be finite`);
      assert.ok(value > 0, `${form.id}.${stat} must be > 0, got ${value}`);
    }
    if (form.passive.cocoonDamageReduction !== undefined) {
      assert.ok(form.passive.cocoonDamageReduction > 0, `${form.id} damage reduction must be positive`);
      assert.ok(form.passive.cocoonDamageReduction < 1, `${form.id} damage reduction would be immunity`);
    }
  }

  // The facehugger trade-off: the clasper is the slow, tough grip; the skitter is the fast one.
  const clasper = getStageForm('clasper');
  const skitter = getStageForm('skitter');
  const clasperSpeed = requireFormNumber(clasper.statMods.speedScale, 'clasper.speedScale');
  const skitterSpeed = requireFormNumber(skitter.statMods.speedScale, 'skitter.speedScale');
  assert.ok(clasperSpeed > 0 && skitterSpeed > 0, 'both facehugger forms must declare a speed');
  assert.ok(
    clasperSpeed < skitterSpeed,
    `clasper (${clasperSpeed}) must be slower than skitter (${skitterSpeed})`
  );
  assert.ok(requireFormNumber(clasper.passive.latchHoldScale, 'clasper.latchHoldScale') > 1, 'the clasper must hold longer');
  assert.ok(requireFormNumber(skitter.passive.drainIntervalScale, 'skitter.drainIntervalScale') < 1, 'the skitter must drain faster');

  // The iron chrysalis is tougher than the base cocoon but never immune.
  const ironReduction = requireFormNumber(
    getStageForm('iron_sac').passive.cocoonDamageReduction,
    'iron_sac.cocoonDamageReduction'
  );
  assert.ok(
    ironReduction > COCOON_DAMAGE_REDUCTION,
    `iron_sac ${ironReduction} must beat the base cocoon ${COCOON_DAMAGE_REDUCTION}`
  );
  assert.ok(ironReduction < 1, `iron_sac ${ironReduction} must not be immunity`);

  // The brood choices trade a big clutch for a bigger swarm; the nymph clutch stays small.
  assert.ok(
    requireFormNumber(getStageForm('brood_sac').passive.clutchEggs, 'brood_sac.clutchEggs') >= 2,
    'the brood sac lays a double clutch'
  );
  assert.ok(
    requireFormNumber(getStageForm('brood_nymph').passive.clutchEggs, 'brood_nymph.clutchEggs') <= 1,
    'the brood nymph clutch stays small'
  );
});

test('the facehugger form choice is offered before the cocoon, never after it', () => {
  const growAt = getLifeStageDef('facehugger').growAtBiomass;
  assert.ok(growAt !== null && growAt > 0, 'the facehugger must grow at a positive biomass');
  assert.ok(FACEHUGGER_CHOICE_BIOMASS > 0, 'the choice gate must open after some hunting');
  assert.ok(
    FACEHUGGER_CHOICE_BIOMASS < (growAt as number),
    `choice at ${FACEHUGGER_CHOICE_BIOMASS} must land strictly before the cocoon at ${growAt}`
  );
});
