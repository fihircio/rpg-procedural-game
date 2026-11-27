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
  getBiomeDisplayName,
  DRONE_EGG_HUNGER_COST,
  EGG_HUNGER_COST,
  ENEMY_LEASH_SECONDS,
  evaluateNestSite,
} from './rules';
import { WorldProp } from './types';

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

test('brood and drone egg rules enforce hunger cost, cooldown, and brood cap', () => {
  assert.equal(canLayBroodEgg(EGG_HUNGER_COST + 10, 0, 0, 0), true);
  assert.equal(canLayBroodEgg(10, 0, 0, 0), false);
  assert.equal(canLayBroodEgg(80, 2, 3, 0), false);
  assert.equal(canLayBroodEgg(80, 0, 0, 0.4), false);
  assert.equal(canLayBroodEgg(EGG_HUNGER_COST + 4, 0, 0, 0, 5, DRONE_EGG_HUNGER_COST), false);
  assert.equal(canLayBroodEgg(DRONE_EGG_HUNGER_COST + 4, 0, 0, 0, 5, DRONE_EGG_HUNGER_COST), true);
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

test('biome weather biases, display names, and modifiers behave as expected', () => {
  assert.equal(getBiomeDisplayName('glacier'), 'Frozen Glacier');
  assert.equal(pickBiomeWeather('caldera', 0.5), 'acid_rain');
  assert.equal(pickBiomeWeather('fernglade', 0.5), 'dense_fog');
  assert.equal(pickBiomeWeather('glacier', 0.5), 'dense_fog');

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

function makeProp(id: number, kind: WorldProp['kind'], x: number, y: number, solid = true, isStump = false): WorldProp {
  return {
    id,
    kind,
    x,
    y,
    radius: 22,
    height: 40,
    hp: 65,
    maxHp: 65,
    destructible: kind === 'tree' && !isStump,
    solid,
    rotation: 0,
    variant: 0,
    hitFlash: 0,
    swayPhase: 0,
    isStump,
  };
}

test('evaluateNestSite classifies rocky defense, dense-tree stealth, open ground, and blocked sites', () => {
  assert.equal(ENEMY_LEASH_SECONDS, 3.0);

  const openRes = evaluateNestSite(0, 0, []);
  assert.equal(openRes.valid, true);
  assert.equal(openRes.suitability, 'open');

  const defenseRes = evaluateNestSite(0, 0, [
    makeProp(1, 'boulder', 120, 0),
    makeProp(2, 'boulder', -130, 40),
  ]);
  assert.equal(defenseRes.valid, true);
  assert.equal(defenseRes.suitability, 'defense');

  const stealthRes = evaluateNestSite(0, 0, [
    makeProp(3, 'tree', 110, 60),
    makeProp(4, 'tree', -120, -40),
  ]);
  assert.equal(stealthRes.valid, true);
  assert.equal(stealthRes.suitability, 'stealth');

  // Stumps no longer count as dense canopy stealth cover
  const stumpRes = evaluateNestSite(0, 0, [
    makeProp(5, 'tree', 110, 60, false, true),
    makeProp(6, 'tree', -120, -40, false, true),
  ]);
  assert.equal(stumpRes.suitability, 'open');

  // Overlapping a solid obstacle makes placement invalid
  const blockedRes = evaluateNestSite(0, 0, [makeProp(7, 'boulder', 20, 0)]);
  assert.equal(blockedRes.valid, false);
});
