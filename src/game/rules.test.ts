import test from 'node:test';
import assert from 'node:assert/strict';
import {
  stepSurvivalResources,
  isTargetInCone,
  calculateThreatLevel,
  canLayBroodEgg,
  resolveCircleObstaclePush,
  pickBiomeWeather,
  getWeatherModifiers,
  EGG_HUNGER_COST,
} from './rules';

test('hunger drains faster while moving and breathing, and drains HP at zero hunger', () => {
  const resting = stepSurvivalResources({
    hp: 100,
    maxHp: 100,
    hunger: 50,
    maxHunger: 100,
    thermal: 100,
    maxThermal: 100,
    isMoving: false,
    isBreathing: false,
    dt: 1,
  });
  const breathing = stepSurvivalResources({
    hp: 100,
    maxHp: 100,
    hunger: 50,
    maxHunger: 100,
    thermal: 100,
    maxThermal: 100,
    isMoving: true,
    isBreathing: true,
    dt: 1,
  });

  assert.ok(breathing.hunger < resting.hunger, 'moving + thermal breath drains more hunger');
  assert.ok(breathing.thermal < 100, 'thermal breath consumes thermal energy');

  const starving = stepSurvivalResources({
    hp: 80,
    maxHp: 100,
    hunger: 0,
    maxHunger: 100,
    thermal: 50,
    maxThermal: 100,
    isMoving: false,
    isBreathing: false,
    dt: 2,
  });
  assert.equal(starving.starving, true);
  assert.ok(starving.hp < 80, 'zero hunger drains health');
});

test('isTargetInCone accurately detects hits inside arc and rejects targets behind', () => {
  assert.equal(isTargetInCone(0, 0, 0, 100, Math.PI / 3, 70, 10, 16), true);
  assert.equal(isTargetInCone(0, 0, 0, 100, Math.PI / 3, -70, 0, 16), false);
  assert.equal(isTargetInCone(0, 0, 0, 100, Math.PI / 3, 150, 0, 10), false);
});

test('brood egg rules enforce hunger cost, cooldown, and brood cap', () => {
  assert.equal(canLayBroodEgg(EGG_HUNGER_COST + 10, 0, 0, 0), true);
  assert.equal(canLayBroodEgg(10, 0, 0, 0), false);
  assert.equal(canLayBroodEgg(80, 2, 3, 0), false);
  assert.equal(canLayBroodEgg(80, 0, 0, 0.4), false);
});

test('threat level scales with time, distance, and kills', () => {
  const early = calculateThreatLevel(5, 100, 0);
  const late = calculateThreatLevel(140, 2400, 15);
  assert.equal(early, 1);
  assert.ok(late > early + 4);
});

test('circle obstacle push resolves overlap cleanly', () => {
  const res = resolveCircleObstaclePush(10, 0, 15, 0, 0, 15);
  assert.equal(res.collided, true);
  assert.ok(Math.abs(res.x - 30) < 0.001);
});

test('biome weather biases and modifiers behave as expected', () => {
  assert.equal(pickBiomeWeather('caldera', 0.5), 'acid_rain');
  assert.equal(pickBiomeWeather('fernglade', 0.5), 'dense_fog');

  const clearMods = getWeatherModifiers('clear', 1);
  assert.equal(clearMods.moveSpeedMultiplier, 1);
  assert.equal(clearMods.visibilityFogAlpha, 0);

  const rainMods = getWeatherModifiers('acid_rain', 1);
  assert.ok(rainMods.moveSpeedMultiplier < 1 && rainMods.moveSpeedMultiplier > 0.8);
  assert.ok(rainMods.rainTintAlpha > 0);

  const fogMods = getWeatherModifiers('dense_fog', 1);
  assert.ok(fogMods.visibilityFogAlpha > 0.5);
  assert.ok(fogMods.moveSpeedMultiplier < 1);
});
