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
  ACID_MELT_DURATION,
  ACID_SPIT_COOLDOWN,
  ACID_SPIT_DIRECT_DAMAGE,
  DRONE_EGG_HUNGER_COST,
  EGG_HUNGER_COST,
  EGG_LAY_DURATION,
  ENEMY_LEASH_SECONDS,
  MAX_BROOD_TOTAL,
  evaluateNestSite,
  computeRearAbdomenEggPosition,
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

test('unlimited brood allows swarming while hunger cost, cooldown, and explicit caps still validate', () => {
  assert.equal(canLayBroodEgg(EGG_HUNGER_COST + 10, 0, 0, 0), true);
  assert.equal(canLayBroodEgg(80, 25, 40, 0), true);
  assert.equal(canLayBroodEgg(10, 0, 0, 0), false);
  assert.equal(canLayBroodEgg(80, 2, 3, 0, MAX_BROOD_TOTAL), false);
  assert.equal(canLayBroodEgg(80, 0, 0, 0.4), false);
  assert.equal(canLayBroodEgg(EGG_HUNGER_COST + 4, 0, 0, 0, Infinity, DRONE_EGG_HUNGER_COST), false);
  assert.equal(canLayBroodEgg(DRONE_EGG_HUNGER_COST + 4, 0, 0, 0, Infinity, DRONE_EGG_HUNGER_COST), true);
  assert.ok(ACID_SPIT_COOLDOWN > 0 && ACID_SPIT_DIRECT_DAMAGE > 0 && ACID_MELT_DURATION > 0);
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

import { getCraterOffset2D, getTerrainHeight2D, getTerrainSlope2D, WORLD_SCALE } from './terrain3d';

test('3D terrain heightmap is flat at spawn clearing, deterministic, and supports acid craters', () => {
  assert.equal(WORLD_SCALE, 0.05);
  assert.equal(getTerrainHeight2D(0, 0, 482917), 0);
  assert.equal(getTerrainHeight2D(120, -90, 482917), 0);

  const h1 = getTerrainHeight2D(920, -640, 482917);
  const h2 = getTerrainHeight2D(920, -640, 482917);
  assert.equal(h1, h2);
  assert.ok(Number.isFinite(getTerrainSlope2D(920, -640, 482917)));

  const craterDepth = getCraterOffset2D(10, 10, [{ x: 10, y: 10, radius: 68, depthMeters: 0.42 }]);
  assert.ok(craterDepth > 5, 'acid crater depresses terrain height inside radius');
  assert.equal(getCraterOffset2D(300, 300, [{ x: 10, y: 10, radius: 68, depthMeters: 0.42 }]), 0);
});

test('rear-abdomen egg laying spawns strictly behind character and respects torsoLength/posture/scale', () => {
  assert.equal(EGG_LAY_DURATION, 1.2);

  for (const angle of [0, Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.6, Math.PI]) {
    const pos = computeRearAbdomenEggPosition(120, -80, angle, 1.0, 0.0, 1.0);
    const dx = pos.x - 120;
    const dy = pos.y - (-80);
    const dot = dx * Math.cos(angle) + dy * Math.sin(angle);
    assert.ok(dot < -15, `expected egg strictly behind player for angle=${angle}, got dot=${dot}`);
  }

  const shortTorso = computeRearAbdomenEggPosition(0, 0, 0, 0.8, 0, 1.0);
  const longTorso = computeRearAbdomenEggPosition(0, 0, 0, 1.5, 0, 1.0);
  assert.ok(Math.abs(longTorso.x) > Math.abs(shortTorso.x), 'longer torso pushes rear egg socket further behind');

  const scaled = computeRearAbdomenEggPosition(0, 0, 0, 1.0, 0, 1.35);
  assert.ok(Math.abs(scaled.x) > Math.abs(shortTorso.x), 'larger scale increases rear egg offset');
});

