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
  getNestSuitabilityName,
  getSkyWeatherLabel,
  getSubterraneanWeatherLabel,
  ACID_MELT_DURATION,
  ACID_SPIT_COOLDOWN,
  ACID_SPIT_DIRECT_DAMAGE,
  DRONE_EGG_HUNGER_COST,
  EGG_HUNGER_COST,
  EGG_LAY_DURATION,
  SAC_BIRTH_DURATION,
  ENEMY_LEASH_SECONDS,
  MAX_BROOD_TOTAL,
  evaluateNestSite,
  computeRearAbdomenEggPosition,
  THIRD_PERSON_ZOOM_MIN,
  THIRD_PERSON_ZOOM_DEFAULT,
  THIRD_PERSON_ZOOM_MAX,
  clampThirdPersonZoom,
  computeThirdPersonCameraFrame,
  WING_GLIDE_MIN_HEIGHT,
  WING_GLIDE_FALL_ACCEL,
  WING_GLIDE_MAX_FALL_SPEED,
  WING_GLIDE_SPEED_MULT,
  WING_FLAP_IMPULSE,
  WING_FLAP_COOLDOWN,
  WIND_DASH_WINDUP_SECONDS,
  WIND_DASH_LUNGE_SECONDS,
  WIND_DASH_SPEED,
  WIND_DASH_DAMAGE_MULT,
  WIND_DASH_KNOCKBACK,
  WIND_DASH_HIT_PADDING,
  WIND_DASH_RECOVER_SECONDS,
  WIND_DASH_RECOVER_HIT_SECONDS,
  WIND_DASH_MIN_RANGE,
  WIND_DASH_MAX_RANGE,
  LAB_VOICE_RADIUS,
  LAB_VOICE_FULL_DISTANCE,
  LAB_VOICE_FADE_RANGE,
  computeVoicePan,
  computeVoiceDistance,
  FOOD_HEAL_MULT,
  CAMP_SPAWN_RADIUS,
  CAMP_CHATTER_RADIUS,
  CAMP_SIGHT_RADIUS,
  CAMPER_PANIC_RADIUS,
  CAMPER_CORNER_RADIUS,
  VLOGGER_FILM_APPROACH,
  VLOGGER_FILM_BACKOFF,
  ADVENTURER_SIGHT_RADIUS,
  ADVENTURER_DISCOVER_DELAY,
  ADVENTURER_COMBAT_RANGE,
  ADVENTURER_KEEP_DISTANCE,
  ADVENTURER_SHOT_DAMAGE,
  ADVENTURER_SHOT_SPEED,
  ADVENTURER_SHOT_WINDUP,
  ADVENTURER_SHOT_COOLDOWN,
  ADVENTURER_DISCOVERY_ALERT,
  LIVESTREAM_START_VIEWERS,
  LIVESTREAM_VIEWERS_PER_CAMERA,
  LIVESTREAM_VIEWER_GROWTH,
  LIVESTREAM_VIEWER_MILESTONES,
  LIVESTREAM_MILESTONE_ALERT,
  LIVESTREAM_ALERT_PER_CAMERA_SEC,
  LIVESTREAM_CLIP_OUT_VIEWERS,
  LIVESTREAM_CLIP_OUT_ALERT,
  LIVESTREAM_LOST_GRACE,
  LIVESTREAM_ENDED_LINGER,
  HEALTH_REGEN_DELAY_SECONDS,
  HEALTH_REGEN_FLAT_PER_SECOND,
  HEALTH_REGEN_MIN_HUNGER,
  HEALTH_REGEN_PCT_PER_SECOND,
  ULTRA_HEALTH_MULT,
  ULTRA_SPAWN_AFTER_PRIME_SECONDS,
  ULTRA_SPAWN_LATE_SECONDS,
  ULTRA_SPAWN_RING,
  stepOutOfCombatRegen,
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
  assert.equal(SAC_BIRTH_DURATION, 15.0);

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

test('terrain chunks share identical boundary heights/normals across seams and bake thermal scorch', async () => {
  const THREE = await import('three');
  const { buildTerrainChunkMesh, bakeTerrainThermalScorch, CHUNK_METERS } = await import('./terrain3d');
  const dummyMat = new THREE.MeshStandardMaterial();
  const c0 = buildTerrainChunkMesh(1, 0, 482917, dummyMat);
  const c1 = buildTerrainChunkMesh(2, 0, 482917, dummyMat);

  const pos0 = c0.geometry.attributes.position;
  const norm0 = c0.geometry.attributes.normal;
  const pos1 = c1.geometry.attributes.position;
  const norm1 = c1.geometry.attributes.normal;

  const rightEdge = CHUNK_METERS * 0.5;
  const leftEdge = -CHUNK_METERS * 0.5;
  let matchedVerts = 0;

  for (let i = 0; i < pos0.count; i++) {
    if (Math.abs(pos0.getX(i) - rightEdge) < 1e-4) {
      const z0 = pos0.getZ(i);
      for (let j = 0; j < pos1.count; j++) {
        if (Math.abs(pos1.getX(j) - leftEdge) < 1e-4 && Math.abs(pos1.getZ(j) - z0) < 1e-4) {
          matchedVerts++;
          assert.ok(Math.abs(pos0.getY(i) - pos1.getY(j)) < 1e-5, 'shared boundary height matches');
          assert.ok(Math.abs(norm0.getX(i) - norm1.getX(j)) < 1e-5, 'shared boundary normal.x matches');
          assert.ok(Math.abs(norm0.getY(i) - norm1.getY(j)) < 1e-5, 'shared boundary normal.y matches');
          assert.ok(Math.abs(norm0.getZ(i) - norm1.getZ(j)) < 1e-5, 'shared boundary normal.z matches');
        }
      }
    }
  }
  assert.ok(matchedVerts >= 25, `expected >= 25 shared edge vertices, got ${matchedVerts}`);

  const centerX = c0.position.x / WORLD_SCALE;
  const centerY = c0.position.z / WORLD_SCALE;
  const scorched = bakeTerrainThermalScorch(c0, centerX, centerY, 90, 0.85);
  assert.equal(scorched, true);
  const scorchAttr = c0.geometry.attributes.aScorchAcid;
  let maxScorch = 0;
  for (let i = 0; i < scorchAttr.count; i++) {
    maxScorch = Math.max(maxScorch, scorchAttr.getX(i));
  }
  assert.ok(maxScorch > 0.5, 'thermal scorch attribute stamped inside radius');

  c0.geometry.dispose();
  c1.geometry.dispose();
  dummyMat.dispose();
});

test('subterranean nesting grants sheltered bonus and cavern biomes report atmospheric labels', () => {
  const cavernNest = evaluateNestSite(0, 0, [], true, true);
  assert.equal(cavernNest.valid, true);
  assert.equal(cavernNest.sheltered, true);
  assert.equal(cavernNest.suitability, 'stealth');
  assert.equal(getNestSuitabilityName('open', true), 'Sheltered Cavern');

  assert.equal(getBiomeDisplayName('cavern'), 'Subterranean Cavern');
  assert.equal(getBiomeDisplayName('thermal_abyss'), 'Thermal Abyss');
  assert.equal(pickBiomeWeather('cavern', 0.5), 'clear');
  assert.equal(pickBiomeWeather('thermal_abyss', 0.9), 'clear');
  assert.equal(getSubterraneanWeatherLabel('cavern'), 'Subterranean Spores');
  assert.equal(getSubterraneanWeatherLabel('thermal_abyss'), 'Thermal Embers');
});

test('high-altitude nesting grants High Vantage bonus and sky weather labels reflect exposure', () => {
  const skyNest = evaluateNestSite(280, 220, [], true, false, true);
  assert.equal(skyNest.valid, true);
  assert.equal(skyNest.highVantage, true);
  assert.equal(skyNest.sheltered, false);
  assert.equal(skyNest.suitability, 'defense');
  assert.equal(getNestSuitabilityName('defense', false, true), 'High Vantage');

  assert.equal(getBiomeDisplayName('high_canopy'), 'High Canopy');
  assert.equal(getBiomeDisplayName('sky_ledges'), 'Sky Ledges');
  assert.equal(getSkyWeatherLabel('clear', 0, false, false), 'Sunlit Tradewinds');
  assert.equal(getSkyWeatherLabel('clear', 0, true, false), 'Highland Gale');
  assert.equal(getSkyWeatherLabel('acid_rain', 0.6, false, false), 'Acid Squall');
  assert.equal(getSkyWeatherLabel('dense_fog', 0.6, false, false), 'Cloud Mist');
  assert.equal(getSkyWeatherLabel('acid_rain', 0.9, true, true), 'Sheltered Overhang');
});

test('3rd-person zoom clamps cleanly and pulls camera back smoothly for full-body framing', () => {
  assert.equal(clampThirdPersonZoom(NaN), THIRD_PERSON_ZOOM_DEFAULT);
  assert.equal(clampThirdPersonZoom(0.1), THIRD_PERSON_ZOOM_MIN);
  assert.equal(clampThirdPersonZoom(9.0), THIRD_PERSON_ZOOM_MAX);

  const zoomedIn = computeThirdPersonCameraFrame({
    zoom: THIRD_PERSON_ZOOM_MIN,
    inNest: false,
    creatureScale: 1.0,
    torsoLength: 1.0,
    abdomenLength: 1.0,
    tailExtension: 0.2,
    pitch: 0,
  });
  const zoomedOut = computeThirdPersonCameraFrame({
    zoom: THIRD_PERSON_ZOOM_MAX,
    inNest: false,
    creatureScale: 1.0,
    torsoLength: 1.0,
    abdomenLength: 1.0,
    tailExtension: 0.2,
    pitch: 0,
  });
  assert.ok(zoomedOut.dist > zoomedIn.dist * 4, 'zooming out pulls camera far back for full-body view');
  assert.ok(zoomedOut.heightOffset > zoomedIn.heightOffset, 'zooming out raises camera vantage cleanly');
  assert.ok(zoomedOut.lookForward < zoomedIn.lookForward, 'zooming out centers full body from head to tail');

  const elongated = computeThirdPersonCameraFrame({
    zoom: THIRD_PERSON_ZOOM_DEFAULT,
    inNest: false,
    creatureScale: 1.4,
    torsoLength: 1.55,
    abdomenLength: 2.0,
    tailExtension: 1.0,
    pitch: 0,
  });
  const baseline = computeThirdPersonCameraFrame({
    zoom: THIRD_PERSON_ZOOM_DEFAULT,
    inNest: false,
    creatureScale: 1.0,
    torsoLength: 1.0,
    abdomenLength: 1.0,
    tailExtension: 0.0,
    pitch: 0,
  });
  assert.ok(elongated.dist > baseline.dist, 'larger and longer Xenogorgon builds frame slightly wider automatically');
});

// ---------------------------------------------------------------------------
// Monstrous Wings — Wing Glide constants
// ---------------------------------------------------------------------------

test('Wing Glide is strictly better than the base canopy glide on every axis', () => {
  // Base canopy glide numbers are engine literals, deliberately not imported:
  // min height 35, fall accel 190, max fall speed 85, speed mult 1.28.
  assert.ok(WING_GLIDE_MIN_HEIGHT < 35, 'wing glide can launch from lower than the base 35');
  assert.ok(WING_GLIDE_FALL_ACCEL < 190, 'wing glide accelerates downward less than the base 190');
  assert.ok(WING_GLIDE_MAX_FALL_SPEED < 85, 'wing glide sinks slower than the base 85');
  assert.ok(WING_GLIDE_SPEED_MULT > 1.28, 'wing glide is faster than the base 1.28 multiplier');
});

test('Wing Glide and wing-flap constants are finite positive numbers', () => {
  const constants = {
    WING_GLIDE_MIN_HEIGHT,
    WING_GLIDE_FALL_ACCEL,
    WING_GLIDE_MAX_FALL_SPEED,
    WING_GLIDE_SPEED_MULT,
    WING_FLAP_IMPULSE,
    WING_FLAP_COOLDOWN,
  };

  for (const [name, value] of Object.entries(constants)) {
    assert.equal(typeof value, 'number', `${name} must be a number`);
    assert.ok(Number.isFinite(value), `${name} must be finite, got ${value}`);
    assert.ok(value > 0, `${name} must be positive, got ${value}`);
  }

  assert.ok(WING_FLAP_IMPULSE > 0, 'a wing beat launches upward');
  assert.ok(WING_FLAP_COOLDOWN > 0, 'wing beats are rate-limited');
  assert.ok(WING_GLIDE_MIN_HEIGHT > 0, 'a wing glide needs positive height');
});




test('the Prime wind dash is readable: telegraph window, reach and damage', () => {
  // Enough warning to sidestep, but short enough to stay scary.
  assert.ok(WIND_DASH_WINDUP_SECONDS >= 0.55 && WIND_DASH_WINDUP_SECONDS <= 0.9);
  // The dash covers ~250 units: long enough to cross the mid-range band, short enough to dodge.
  const reach = WIND_DASH_SPEED * WIND_DASH_LUNGE_SECONDS;
  assert.ok(reach >= 200 && reach <= 300, `dash reaches ${reach} units`);
  assert.ok(WIND_DASH_SPEED > 500, 'fast enough to read as a dash');
  // It hits softer than the ember slam and leaves her open, especially on a miss.
  assert.ok(WIND_DASH_DAMAGE_MULT > 0 && WIND_DASH_DAMAGE_MULT < 1);
  assert.ok(WIND_DASH_KNOCKBACK > 0);
  assert.ok(WIND_DASH_HIT_PADDING > 0);
  assert.ok(WIND_DASH_RECOVER_SECONDS >= 1.0);
  assert.ok(WIND_DASH_RECOVER_HIT_SECONDS >= WIND_DASH_RECOVER_SECONDS);
  // Only chosen in the mid-range band.
  assert.ok(WIND_DASH_MIN_RANGE > 0);
  assert.ok(WIND_DASH_MIN_RANGE < WIND_DASH_MAX_RANGE);
  assert.ok(WIND_DASH_MAX_RANGE <= 600);
});

test('lab voices are panned to the speaker side and fade with distance', () => {
  assert.ok(LAB_VOICE_RADIUS >= 400 && LAB_VOICE_RADIUS <= 800, 'voice reach is a few seconds of walking');
  assert.ok(LAB_VOICE_FULL_DISTANCE > 0 && LAB_VOICE_FULL_DISTANCE < LAB_VOICE_FADE_RANGE);

  // Facing +X (angle 0): a speaker to the south (+Y) is on the right; north (-Y) is on the left.
  assert.ok(computeVoicePan(0, 100, 100) > 0.5, 'right side pans right');
  assert.ok(computeVoicePan(0, 100, -100) < -0.5, 'left side pans left');
  // Straight ahead and straight behind are centred.
  assert.ok(Math.abs(computeVoicePan(0, 100, 0)) < 0.01);
  assert.ok(Math.abs(computeVoicePan(0, -100, 0)) < 0.01);
  // Never hard-clips to exactly ±1.
  assert.ok(computeVoicePan(0, 0, 100) <= 0.9 && computeVoicePan(0, 0, -100) >= -0.9);
  // Rotating the listener rotates the pan (facing +Y: the same +X speaker is now on the left).
  assert.ok(computeVoicePan(Math.PI / 2, 100, 0) < -0.5);

  // Distance: close voices are clear (0), far ones fade to 1, monotonic between.
  assert.equal(computeVoiceDistance(0), 0);
  assert.equal(computeVoiceDistance(LAB_VOICE_FULL_DISTANCE), 0);
  assert.equal(computeVoiceDistance(LAB_VOICE_FULL_DISTANCE + LAB_VOICE_FADE_RANGE), 1);
  assert.equal(computeVoiceDistance(9999), 1);
  assert.ok(computeVoiceDistance(250) > 0 && computeVoiceDistance(250) < 1);
  assert.ok(computeVoiceDistance(200) < computeVoiceDistance(400), 'farther is more muffled');
});

test('vitality: out-of-combat regeneration, richer food and the Ultra', () => {
  // Bigger pools by design: food heals more, and regen only starts after a quiet spell.
  assert.ok(FOOD_HEAL_MULT > 1, 'food heals more than before');
  assert.ok(HEALTH_REGEN_DELAY_SECONDS > 0 && HEALTH_REGEN_PCT_PER_SECOND > 0 && HEALTH_REGEN_FLAT_PER_SECOND > 0);
  const fresh = stepOutOfCombatRegen({ hp: 100, maxHp: 300, hunger: 60, sinceHurt: 0, dt: 0.1 });
  assert.equal(fresh.hp, 100, 'no regen while the hit is still fresh');
  assert.equal(fresh.regenerating, false);
  assert.equal(fresh.ratePerSec, 0);
  const justBefore = stepOutOfCombatRegen({ hp: 100, maxHp: 300, hunger: 60, sinceHurt: HEALTH_REGEN_DELAY_SECONDS - 0.01, dt: 0.1 });
  assert.equal(justBefore.hp, 100, 'still no regen just before the delay');
  const healing = stepOutOfCombatRegen({ hp: 100, maxHp: 300, hunger: 60, sinceHurt: HEALTH_REGEN_DELAY_SECONDS, dt: 1 });
  const expectedRate = 300 * HEALTH_REGEN_PCT_PER_SECOND + HEALTH_REGEN_FLAT_PER_SECOND;
  assert.equal(healing.regenerating, true);
  assert.ok(Math.abs(healing.ratePerSec - expectedRate) < 1e-9);
  assert.ok(Math.abs(healing.hp - (100 + expectedRate)) < 1e-9, 'heals the expected rate once the delay is over');
  const starved = stepOutOfCombatRegen({ hp: 100, maxHp: 300, hunger: HEALTH_REGEN_MIN_HUNGER - 1, sinceHurt: 99, dt: 1 });
  assert.equal(starved.hp, 100, 'no regen while starving');
  assert.equal(starved.regenerating, false);
  const capped = stepOutOfCombatRegen({ hp: 299, maxHp: 300, hunger: 80, sinceHurt: 99, dt: 10 });
  assert.equal(capped.hp, 300, 'never overheals');
  const full = stepOutOfCombatRegen({ hp: 300, maxHp: 300, hunger: 80, sinceHurt: 99, dt: 1 });
  assert.equal(full.regenerating, false);

  // The Gigantic Ultra wakes with exactly three times our max health.
  assert.equal(ULTRA_HEALTH_MULT, 3);
  assert.ok(ULTRA_SPAWN_RING > 300 && ULTRA_SPAWN_RING < 800, 'the Ultra appears at a boss-sized ring');
  assert.ok(ULTRA_SPAWN_LATE_SECONDS > 85, 'it is a late threat (after the Prime first spawns)');
  assert.ok(ULTRA_SPAWN_AFTER_PRIME_SECONDS >= 5 && ULTRA_SPAWN_AFTER_PRIME_SECONDS <= 30, 'a short pause after the Prime falls');
});

test('jungle-camp humans and the livestream are tuned as intended', () => {
  // Camp distances nest: wake > chatter > sight > backoff / corner.
  assert.ok(CAMP_SPAWN_RADIUS > CAMP_CHATTER_RADIUS && CAMP_CHATTER_RADIUS > CAMP_SIGHT_RADIUS);
  assert.ok(CAMPER_PANIC_RADIUS > CAMPER_CORNER_RADIUS);
  assert.ok(VLOGGER_FILM_BACKOFF > 0 && VLOGGER_FILM_APPROACH > VLOGGER_FILM_BACKOFF);
  assert.ok(ADVENTURER_COMBAT_RANGE > ADVENTURER_SIGHT_RADIUS && ADVENTURER_SIGHT_RADIUS > ADVENTURER_KEEP_DISTANCE);
  assert.ok(ADVENTURER_DISCOVER_DELAY > 0 && ADVENTURER_DISCOVER_DELAY < 2, 'a short beat of disbelief before they shoot');
  assert.ok(ADVENTURER_SHOT_DAMAGE > 0 && ADVENTURER_SHOT_SPEED > 300);
  assert.ok(ADVENTURER_SHOT_COOLDOWN > ADVENTURER_SHOT_WINDUP, 'there is a real window to dodge between shots');
  assert.ok(ADVENTURER_DISCOVERY_ALERT > 0);

  // The stream: milestones ascend and each pays more alert; a start audience below the first milestone.
  assert.equal(LIVESTREAM_VIEWER_MILESTONES.length, LIVESTREAM_MILESTONE_ALERT.length);
  for (let i = 1; i < LIVESTREAM_VIEWER_MILESTONES.length; i++) {
    assert.ok(LIVESTREAM_VIEWER_MILESTONES[i] > LIVESTREAM_VIEWER_MILESTONES[i - 1]);
  }
  assert.ok(LIVESTREAM_START_VIEWERS < LIVESTREAM_VIEWER_MILESTONES[0]);
  assert.ok(LIVESTREAM_MILESTONE_ALERT[0] > 0 && LIVESTREAM_MILESTONE_ALERT[2] > LIVESTREAM_MILESTONE_ALERT[0]);
  assert.ok(LIVESTREAM_CLIP_OUT_VIEWERS <= LIVESTREAM_VIEWER_MILESTONES[0]);
  assert.ok(LIVESTREAM_CLIP_OUT_ALERT > 0 && LIVESTREAM_LOST_GRACE > 0 && LIVESTREAM_ENDED_LINGER > 0);
  assert.ok(LIVESTREAM_ALERT_PER_CAMERA_SEC > 0);

  // A two-camera stream hits 1K viewers in a few seconds; a single camera takes longer.
  let viewers = LIVESTREAM_START_VIEWERS;
  let twoCamSecs = 0;
  while (viewers < 1000 && twoCamSecs < 30) {
    viewers += 2 * (LIVESTREAM_VIEWERS_PER_CAMERA + viewers * LIVESTREAM_VIEWER_GROWTH);
    twoCamSecs += 1;
  }
  assert.ok(twoCamSecs >= 3 && twoCamSecs <= 10, `two cameras hit the first milestone quickly (took ${twoCamSecs}s)`);
  viewers = LIVESTREAM_START_VIEWERS;
  let oneCamSecs = 0;
  while (viewers < 1000 && oneCamSecs < 40) {
    viewers += LIVESTREAM_VIEWERS_PER_CAMERA + viewers * LIVESTREAM_VIEWER_GROWTH;
    oneCamSecs += 1;
  }
  assert.ok(oneCamSecs > twoCamSecs && oneCamSecs <= 16, `one camera is slower to go viral (took ${oneCamSecs}s)`);
});
