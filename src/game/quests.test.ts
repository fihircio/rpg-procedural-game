import test from 'node:test';
import assert from 'node:assert/strict';
import {
  QUEST_CATEGORIES,
  QUEST_DEFS,
  QUEST_TOTAL,
  QUEST_TOTAL_REWARD,
  activeQuestFor,
  advanceQuests,
  allQuestsComplete,
  chainQuests,
  createQuestLog,
  questChainViews,
  questCompletion,
  questView,
} from './quests';
import type { QuestCategory, QuestLog } from './quests';

/**
 * Feed a chain's active quest its own metric until the whole chain is finished.
 * Each event only ever completes the quest that was active when it was fed, which
 * makes the run-completion test read as "walk the three chains".
 */
function completeChain(log: QuestLog, category: QuestCategory): { log: QuestLog; rewardBiomass: number } {
  let current = log;
  let rewardBiomass = 0;
  let active = activeQuestFor(current, category);
  while (active !== null) {
    const def = active;
    const result = advanceQuests(current, def.metric, def.target);
    assert.equal(result.completed.length, 1, `expected ${def.id} to complete in a single event`);
    assert.equal(result.completed[0].id, def.id);
    rewardBiomass += result.rewardBiomass;
    current = result.log;
    active = activeQuestFor(current, category);
  }
  return { log: current, rewardBiomass };
}

test('quest catalogue is twelve quests in three chains of four with a matching total reward', () => {
  assert.equal(QUEST_TOTAL, 12);
  assert.equal(QUEST_DEFS.length, QUEST_TOTAL);
  assert.deepEqual(QUEST_CATEGORIES, ['exploration', 'hunt', 'evolution']);
  assert.equal(new Set(QUEST_DEFS.map((q) => q.id)).size, QUEST_TOTAL);

  for (const category of QUEST_CATEGORIES) {
    const chain = chainQuests(category);
    assert.equal(chain.length, 4, `${category} chain should hold four quests`);
    for (const def of chain) {
      assert.equal(def.category, category);
      assert.ok(def.target > 0, `${def.id} needs a positive target`);
      assert.ok(def.rewardBiomass > 0, `${def.id} needs a positive reward`);
    }
  }

  const summed = QUEST_DEFS.reduce((sum, q) => sum + q.rewardBiomass, 0);
  assert.equal(QUEST_TOTAL_REWARD, summed);
  assert.equal(QUEST_TOTAL_REWARD, 685);
});

test('a fresh quest log starts every quest at zero progress and reports no completion', () => {
  const log = createQuestLog();
  assert.equal(Object.keys(log).length, QUEST_TOTAL);

  for (const def of QUEST_DEFS) {
    const state = log[def.id];
    assert.ok(state);
    assert.equal(state.id, def.id);
    assert.equal(state.progress, 0);
    assert.equal(state.completed, false);
  }

  assert.deepEqual(questCompletion(log), { completed: 0, total: 12 });
  assert.equal(allQuestsComplete(log), false);

  const views = questChainViews(log);
  assert.equal(views.length, QUEST_CATEGORIES.length);
  for (let i = 0; i < QUEST_CATEGORIES.length; i++) {
    const category = QUEST_CATEGORIES[i];
    const first = chainQuests(category)[0];
    assert.equal(views[i].category, category);
    assert.equal(views[i].id, first.id);
    assert.equal(views[i].progress, 0);
    assert.equal(views[i].completed, false);
    assert.equal(views[i].target, first.target);
  }
});

function activeId(log: QuestLog, category: QuestCategory): string {
  const active = activeQuestFor(log, category);
  assert.ok(active, `${category} chain should still have an active quest`);
  return active.id;
}

test('only the first unfinished quest of a chain can advance', () => {
  const fresh = createQuestLog();

  // Sky and cavern events are inert while the first biome quest holds the chain.
  const ignored = advanceQuests(fresh, 'skyVisited', 1);
  assert.equal(ignored.log, fresh);
  assert.deepEqual(ignored.completed, []);
  assert.equal(ignored.rewardBiomass, 0);

  // Finish the two biome quests so the cavern quest becomes the active link.
  let log = advanceQuests(fresh, 'biomesDiscovered', 3).log;
  assert.equal(activeId(log, 'exploration'), 'explore-six-biomes');
  // The HUD view for a live chain shows the newly-active quest at zero.
  const midChainView = questChainViews(log).find((v) => v.category === 'exploration');
  assert.ok(midChainView);
  assert.equal(midChainView.id, 'explore-six-biomes');
  assert.equal(midChainView.progress, 0);
  assert.equal(midChainView.completed, false);
  log = advanceQuests(log, 'biomesDiscovered', 3).log;
  assert.equal(activeId(log, 'exploration'), 'explore-cavern');

  // A later quest's metric must not leak backwards into the active one.
  const skipped = advanceQuests(log, 'skyVisited', 1);
  assert.equal(skipped.log, log);
  assert.deepEqual(skipped.completed, []);
  assert.equal(log['explore-cavern'].progress, 0);
  assert.equal(log['explore-sky'].progress, 0);

  // Completing the cavern quest hands the chain to the sky quest, still at zero.
  const cavern = advanceQuests(log, 'cavernVisited');
  assert.equal(cavern.completed.length, 1);
  assert.equal(cavern.completed[0].id, 'explore-cavern');
  assert.equal(cavern.log['explore-sky'].progress, 0);
  assert.equal(cavern.log['explore-sky'].completed, false);
  assert.equal(activeId(cavern.log, 'exploration'), 'explore-sky');
});

test('progress clamps at the target, pays the reward, and never mutates the input log', () => {
  const log = createQuestLog();
  const result = advanceQuests(log, 'biomesDiscovered', 99);

  // Input is untouched: the returned log is a new object with only that quest changed.
  assert.equal(log['explore-three-biomes'].progress, 0);
  assert.equal(log['explore-three-biomes'].completed, false);
  assert.notEqual(result.log, log);
  assert.equal(result.log['explore-three-biomes'].progress, 3);
  assert.equal(result.log['explore-three-biomes'].completed, true);
  assert.deepEqual(result.completed.map((d) => d.id), ['explore-three-biomes']);
  assert.equal(result.rewardBiomass, QUEST_DEFS[0].rewardBiomass);

  // The next link becomes active from zero progress.
  assert.deepEqual(result.log['explore-six-biomes'], {
    id: 'explore-six-biomes',
    progress: 0,
    completed: false,
  });
  assert.equal(questCompletion(result.log).completed, 1);
});

test('a single event never completes two quests of the same chain', () => {
  // The first two hunt quests share the kills metric.
  const result = advanceQuests(createQuestLog(), 'kills', 100);
  assert.deepEqual(result.completed.map((d) => d.id), ['hunt-five-kills']);
  assert.equal(result.rewardBiomass, QUEST_DEFS[4].rewardBiomass);
  assert.equal(result.log['hunt-ten-more-kills'].progress, 0);
  assert.equal(result.log['hunt-ten-more-kills'].completed, false);
  assert.equal(activeId(result.log, 'hunt'), 'hunt-ten-more-kills');
});

test('advanceQuests ignores non-positive and non-finite amounts', () => {
  const log = createQuestLog();
  const amounts = [0, -1, -999, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const amount of amounts) {
    const result = advanceQuests(log, 'kills', amount);
    assert.equal(result.log, log, `amount ${amount} must leave the log untouched`);
    assert.deepEqual(result.completed, []);
    assert.equal(result.rewardBiomass, 0);
  }

  // The default amount is one event of progress.
  const one = advanceQuests(log, 'kills');
  assert.equal(one.log['hunt-five-kills'].progress, 1);
});

test('a metric that no active quest wants leaves the log untouched', () => {
  const log = createQuestLog();
  const result = advanceQuests(log, 'apexReached', 1);
  assert.equal(result.log, log);
  assert.deepEqual(result.completed, []);
  assert.equal(result.rewardBiomass, 0);
  assert.deepEqual(log, createQuestLog());
});

test('questView projects a def plus its stored progress without exposing state', () => {
  const log = advanceQuests(createQuestLog(), 'kills', 2).log;
  const def = QUEST_DEFS.find((q) => q.id === 'hunt-five-kills');
  assert.ok(def);

  assert.deepEqual(questView(log, def), {
    id: 'hunt-five-kills',
    category: 'hunt',
    title: def.title,
    description: def.description,
    progress: 2,
    target: 5,
    rewardBiomass: def.rewardBiomass,
    completed: false,
  });

  // A log missing the entry reads as untouched rather than throwing.
  const missing = questView({}, def);
  assert.equal(missing.progress, 0);
  assert.equal(missing.completed, false);
});

test('walking all three chains finishes the run and pays exactly QUEST_TOTAL_REWARD', () => {
  let log = createQuestLog();
  let earned = 0;
  for (const category of QUEST_CATEGORIES) {
    const step = completeChain(log, category);
    log = step.log;
    earned += step.rewardBiomass;
    assert.equal(activeQuestFor(log, category), null, `${category} chain should be finished`);
  }

  assert.equal(earned, QUEST_TOTAL_REWARD);
  assert.deepEqual(questCompletion(log), { completed: QUEST_TOTAL, total: QUEST_TOTAL });
  assert.equal(allQuestsComplete(log), true);

  // A finished chain's HUD view locks onto its last quest, fully completed.
  const views = questChainViews(log);
  assert.equal(views.length, QUEST_CATEGORIES.length);
  for (const category of QUEST_CATEGORIES) {
    const chain = chainQuests(category);
    const last = chain[chain.length - 1];
    const view = views.find((v) => v.category === category);
    assert.ok(view);
    assert.equal(view.id, last.id);
    assert.equal(view.progress, last.target);
    assert.equal(view.completed, true);
  }
});
