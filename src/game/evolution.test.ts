import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBroodStats,
  computeMatriarchStats,
  createDefaultAppearance,
  createInitialEvolutionState,
  getUpgradeCost,
  purchaseUpgrade,
  sanitizeAppearance,
} from './evolution';

test('evolution upgrade purchases spend biomass, respect max caps, and reject insufficient biomass', () => {
  let state = createInitialEvolutionState();
  let biomass = 45;

  const cost1 = getUpgradeCost('broodSpeed', state.broodSpeed);
  assert.equal(cost1, 18);

  const buy1 = purchaseUpgrade(state, biomass, 'broodSpeed');
  assert.equal(buy1.purchased, true);
  assert.equal(buy1.nextBiomass, 27);
  state = buy1.nextState;
  biomass = buy1.nextBiomass;

  // Next level costs 30 > 27 -> should reject
  const failBuy = purchaseUpgrade(state, biomass, 'broodSpeed');
  assert.equal(failBuy.purchased, false);
  assert.equal(failBuy.nextBiomass, 27);
  assert.equal(failBuy.nextState.broodSpeed, 1);

  // Max out broodCap (3 levels)
  biomass = 500;
  for (let i = 0; i < 4; i++) {
    const res = purchaseUpgrade(state, biomass, 'broodCap');
    state = res.nextState;
    biomass = res.nextBiomass;
  }
  assert.equal(state.broodCap, 3);
  assert.equal(getUpgradeCost('broodCap', state.broodCap), null);
});

test('brood upgrades measurably increase speed, DPS, vitality, and swarm capacity', () => {
  const base = computeBroodStats(createInitialEvolutionState());
  const evolved = computeBroodStats({
    broodSpeed: 3,
    broodDps: 4,
    broodCap: 2,
    bodyGrowth: 0,
  });

  assert.ok(evolved.chaseSpeed > base.chaseSpeed);
  assert.ok(evolved.followSpeed > base.followSpeed);
  assert.ok(evolved.dps > base.dps * 2.5);
  assert.ok(evolved.maxHp > base.maxHp);
  assert.equal(evolved.maxBrood, base.maxBrood + 2);
  assert.ok(evolved.eggHatchTime < base.eggHatchTime);
});

test('matriarch body growth and appearance customization expand scale, range, and sanitize bounds', () => {
  const appearance = sanitizeAppearance({
    bodyScale: 2.5,
    tailScale: 0.2,
    crestStyle: 'crown',
    clawStyle: 'scythe',
    carapaceColor: '#362022',
    accentColor: 'invalid-color',
    features: { wingFins: true, mandibles: true },
  });

  assert.equal(appearance.bodyScale, 1.45);
  assert.equal(appearance.tailScale, 0.8);
  assert.equal(appearance.crestStyle, 'crown');
  assert.equal(appearance.clawStyle, 'scythe');
  assert.equal(appearance.carapaceColor, '#362022');
  assert.equal(appearance.accentColor, createDefaultAppearance().accentColor);
  assert.equal(appearance.features.wingFins, true);
  assert.equal(appearance.features.mandibles, true);

  const stats = computeMatriarchStats(
    { broodSpeed: 0, broodDps: 0, broodCap: 0, bodyGrowth: 3 },
    appearance
  );
  assert.ok(stats.scaleMultiplier > 1.4);
  assert.equal(stats.maxHpBonus, 45);
  assert.equal(stats.slashDamageBonus, 18);
  assert.ok(stats.slashRangeTotal > 135);
});
