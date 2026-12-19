import { BiomeId, NestPreview, NestSuitability, WeatherKind, WorldProp } from './types';

export const CHUNK_SIZE = 720;
export const SPAWN_SAFE_RADIUS = 240;
export const MAX_BROOD_TOTAL = 5;
export const EGG_HUNGER_COST = 14;
export const EGG_HATCH_TIME = 3.2;
export const SLASH_COOLDOWN = 0.34;
export const SLASH_RANGE = 112;
export const SLASH_ARC_RAD = Math.PI * 0.88; // ~158 deg sweep
export const THERMAL_RANGE = 235;
export const THERMAL_HALF_ANGLE = 0.42; // ~48 deg total cone
export const MAX_CONCURRENT_ATTACKERS = 3;

export const ENEMY_LEASH_SECONDS = 3.0;
export const NEST_BUILD_RADIUS = 148;
export const NEST_BUILD_REACH = 210;
export const NEST_REINFORCE_WOOD_COST = 3;

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function lerpAngle(a: number, b: number, t: number): number {
  const diff = normalizeAngle(b - a);
  return normalizeAngle(a + diff * t);
}

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export interface SurvivalStepInput {
  hp: number;
  maxHp: number;
  hunger: number;
  maxHunger: number;
  thermal: number;
  maxThermal: number;
  isMoving: boolean;
  isBreathing: boolean;
  dt: number;
}

export interface SurvivalStepOutput {
  hp: number;
  hunger: number;
  thermal: number;
  starving: boolean;
  isBreathing: boolean;
}

/**
 * Pure survival resource step:
 * - Hunger drains slowly at rest, faster when moving, fastest when using Thermal Breath.
 * - Hitting 0 hunger drains HP steadily.
 * - Thermal energy drains while breathing and regenerates when idle/not breathing.
 */
export function stepSurvivalResources(input: SurvivalStepInput): SurvivalStepOutput {
  const { maxHp, maxHunger, maxThermal, isMoving, dt } = input;
  let { hp, hunger, thermal, isBreathing } = input;

  if (isBreathing && thermal <= 0.5) {
    isBreathing = false;
  }

  let hungerDrain = 0.95; // passive metabolism per sec
  if (isMoving) hungerDrain += 0.65;
  if (isBreathing) hungerDrain += 2.2;

  hunger = clamp(hunger - hungerDrain * dt, 0, maxHunger);

  const starving = hunger <= 0.01;
  if (starving) {
    hp = clamp(hp - 4.2 * dt, 0, maxHp);
  }

  if (isBreathing) {
    thermal = clamp(thermal - 28 * dt, 0, maxThermal);
    if (thermal <= 0) {
      isBreathing = false;
    }
  } else {
    const regenRate = hunger > 15 ? 16 : 8;
    thermal = clamp(thermal + regenRate * dt, 0, maxThermal);
  }

  return {
    hp,
    hunger,
    thermal,
    starving,
    isBreathing,
  };
}

/**
 * Checks whether a target circle (tx, ty, targetRadius) falls inside an attacker's
 * forward cone/arc defined by origin (ox, oy), facingAngle, maxRange, and halfAngle.
 */
export function isTargetInCone(
  ox: number,
  oy: number,
  facingAngle: number,
  maxRange: number,
  halfAngle: number,
  tx: number,
  ty: number,
  targetRadius = 0
): boolean {
  const dx = tx - ox;
  const dy = ty - oy;
  const d = Math.hypot(dx, dy);
  if (d > maxRange + targetRadius) return false;
  if (d <= targetRadius * 0.8 + 12) return true; // point-blank hit
  const angleToTarget = Math.atan2(dy, dx);
  const diff = Math.abs(normalizeAngle(angleToTarget - facingAngle));
  // Expand tolerance slightly by angular subtense of target radius
  const angularSlack = Math.asin(clamp(targetRadius / Math.max(d, 1), 0, 0.85));
  return diff <= halfAngle + angularSlack;
}

export function calculateThreatLevel(elapsedSec: number, distanceFromSpawn: number, kills: number): number {
  const timeFactor = elapsedSec / 38;
  const distFactor = distanceFromSpawn / 1400;
  const killFactor = kills * 0.14;
  return Math.max(1, Math.floor(1 + timeFactor + distFactor + killFactor));
}

export function calculateDayNumber(elapsedSec: number): number {
  return 1 + Math.floor(elapsedSec / 60);
}

export const LEAP_COOLDOWN = 3.6;
export const LEAP_DURATION = 0.42;
export const LEAP_DISTANCE = 230;
export const LEAP_AOE_RADIUS = 135;
export const LEAP_STUN_BASE = 1.2;
export const NEST_RADIUS = NEST_BUILD_RADIUS;
export const NEST_MAX_FOOD = 200;
export const DRONE_EGG_HUNGER_COST = 18;
export const ROAR_COOLDOWN = 4.0;
export const ACID_SPIT_COOLDOWN = 0.45;
export const ACID_SPIT_SPEED = 620;
export const ACID_SPIT_SPLASH_RADIUS = 72;
export const ACID_SPIT_DIRECT_DAMAGE = 36;
export const ACID_SPIT_SPLASH_DAMAGE = 22;
export const ACID_MELT_DURATION = 4.5;
export const ACID_MELT_TICK_DAMAGE = 12;

/**
 * Evaluates terrain suitability for placing a player burrow nest at (wx, wy):
 * - Near rocks/cliffs (>= 2 boulders/altars/ice ledges nearby) -> 'defense' (High Defense, unpathable to ground foes)
 * - Inside dense trees (>= 2 living trees nearby) -> 'stealth' (High Stealth, hidden from passing patrols)
 * - Open ground -> 'open' (Fast Hatching 2.5x, exposed to patrols)
 */
export function evaluateNestSite(
  wx: number,
  wy: number,
  props: readonly WorldProp[],
  active = true,
  inCavern = false,
  inSky = false
): NestPreview {
  let blocked = false;
  let nearbyRocks = 0;
  let nearbyTrees = 0;

  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    const d = Math.hypot(p.x - wx, p.y - wy);
    if (p.solid && !p.isStump && d < p.radius + 42) {
      blocked = true;
    }
    if (
      (p.kind === 'boulder' ||
        p.kind === 'altar' ||
        p.kind === 'ice_patch' ||
        p.kind === 'stalagmite' ||
        p.kind === 'cave_pillar' ||
        p.kind === 'crystal_cluster' ||
        p.kind === 'wind_spire' ||
        p.kind === 'sky_overhang') &&
      d <= 220
    ) {
      nearbyRocks++;
    } else if (p.kind === 'tree' && !p.isStump && p.solid && d <= 220) {
      nearbyTrees++;
    }
  }

  let suitability: NestSuitability = 'open';
  let label = 'Open Ground · Fast Hatching';
  let detail = '2.5x Egg Incubation · Exposed to Patrols';
  let sheltered = false;
  let highVantage = false;

  if (inCavern) {
    suitability = 'stealth';
    sheltered = true;
    label = 'Sheltered Cavern · Safe Hatching';
    detail = 'Rain Immune · 2.4x Drone Incubation · Hidden from Surface';
  } else if (inSky) {
    suitability = 'defense';
    highVantage = true;
    label = 'High Vantage · Sky Cliff Defense';
    detail = 'Wide Sightlines · Ground Patrol Immune · 2.1x Hatch';
  } else if (nearbyRocks >= 2) {
    suitability = 'defense';
    label = 'Rocky Ridge · High Defense';
    detail = 'Unpathable Ridge Wall Blocks Ground Foes · 1.8x Hatch';
  } else if (nearbyTrees >= 2) {
    suitability = 'stealth';
    label = 'Dense Canopy · High Stealth';
    detail = 'Hidden from Passing Patrols · 1.8x Hatch';
  }

  if (blocked) {
    detail = inCavern
      ? 'Blocked by Cavern Formation — Move to Clear Floor'
      : inSky
        ? 'Blocked on Sky Ledge — Move to Open Plateau'
        : 'Blocked by Obstacle — Move to Clear Spot';
  }

  return {
    active,
    x: wx,
    y: wy,
    radius: NEST_BUILD_RADIUS,
    valid: !blocked,
    suitability,
    label,
    detail,
    nearbyRocks,
    nearbyTrees,
    sheltered,
    highVantage,
  };
}

export function getNestSuitabilityName(
  suitability: NestSuitability,
  sheltered = false,
  highVantage = false
): string {
  if (sheltered) return 'Sheltered Cavern';
  if (highVantage) return 'High Vantage';
  switch (suitability) {
    case 'defense':
      return 'High Defense';
    case 'stealth':
      return 'High Stealth';
    case 'open':
      return 'Fast Hatching';
  }
}

export function getBiomeDisplayName(id: BiomeId): string {
  switch (id) {
    case 'canopy':
      return 'Emerald Canopy';
    case 'fernglade':
      return 'Sunlit Fernglade';
    case 'ruins':
      return 'Site-501 Ruins';
    case 'caldera':
      return 'Thermal Caldera';
    case 'glacier':
      return 'Frozen Glacier';
    case 'high_canopy':
      return 'High Canopy';
    case 'sky_ledges':
      return 'Sky Ledges';
    case 'cavern':
      return 'Subterranean Cavern';
    case 'thermal_abyss':
      return 'Thermal Abyss';
  }
}

export function resolveCircleObstaclePush(
  px: number,
  py: number,
  pRadius: number,
  ox: number,
  oy: number,
  oRadius: number
): { x: number; y: number; collided: boolean } {
  const dx = px - ox;
  const dy = py - oy;
  const minDist = pRadius + oRadius;
  const d2 = dx * dx + dy * dy;
  if (d2 >= minDist * minDist) {
    return { x: px, y: py, collided: false };
  }
  const d = Math.sqrt(d2);
  if (d < 0.0001) {
    return { x: ox + minDist, y: oy, collided: true };
  }
  const overlap = minDist - d;
  return {
    x: px + (dx / d) * overlap,
    y: py + (dy / d) * overlap,
    collided: true,
  };
}

export const EGG_LAY_DURATION = 1.2;
export const SAC_BIRTH_DURATION = 15.0;

export const THIRD_PERSON_ZOOM_MIN = 0.45;
export const THIRD_PERSON_ZOOM_DEFAULT = 1.25;
export const THIRD_PERSON_ZOOM_MAX = 2.8;

export function clampThirdPersonZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return THIRD_PERSON_ZOOM_DEFAULT;
  return clamp(zoom, THIRD_PERSON_ZOOM_MIN, THIRD_PERSON_ZOOM_MAX);
}

export function computeThirdPersonCameraFrame(params: {
  zoom: number;
  inNest: boolean;
  creatureScale: number;
  torsoLength: number;
  abdomenLength: number;
  tailExtension: number;
  pitch: number;
}): { dist: number; heightOffset: number; pitchArc: number; lookForward: number } {
  const z = clampThirdPersonZoom(params.zoom);
  const bodyReach =
    0.84 +
    0.16 * Math.max(0.7, params.creatureScale) +
    Math.max(0, params.torsoLength - 1) * 0.26 +
    Math.max(0, params.abdomenLength - 1) * 0.14 +
    Math.max(0, params.tailExtension) * 0.2;
  const baseDist = (params.inNest ? 4.8 : 6.0) * bodyReach;
  const dist = baseDist * z;
  const heightOffset = 1.32 + dist * 0.28;
  const pitchArc = Math.sin(params.pitch) * (1.8 + dist * 0.3);
  const lookForward = lerp(0.85, -0.45, clamp((z - 0.55) / 1.15, 0, 1));
  return { dist, heightOffset, pitchArc, lookForward };
}

export function canLayBroodEgg(
  hunger: number,
  activeEggs: number,
  activeHatchlings: number,
  cooldown: number,
  maxBrood = Infinity,
  cost = EGG_HUNGER_COST
): boolean {
  if (cooldown > 0) return false;
  if (hunger < cost + 4) return false; // prevent accidental suicide on egg lay
  if (Number.isFinite(maxBrood) && activeEggs + activeHatchlings >= maxBrood) return false;
  return true;
}

/**
 * Computes the world 2D spawn position directly behind the Xenogorgon's rear abdomen
 * socket (in 2D simulation units), respecting Torso Length, Abdomen Posture, and Scale.
 * Guaranteed to lie strictly behind the creature's facing direction.
 */
export function computeRearAbdomenEggPosition(
  playerX: number,
  playerY: number,
  bodyAngle: number,
  torsoLength: number,
  abdomenPosture: number,
  scaleMultiplier: number,
  lateralSpread = 0
): { x: number; y: number } {
  // Matches 3D rear abdomen segment posterior socket: (0.24 - 1.15 * torsoLength - 0.14) meters behind root * 20 sim units/m
  const backMeters = Math.max(0.85, (1.15 * torsoLength - 0.1) * Math.cos(abdomenPosture * 0.45)) * scaleMultiplier;
  const backSimUnits = backMeters * 20;
  const dirX = Math.cos(bodyAngle);
  const dirY = Math.sin(bodyAngle);
  const rightX = -dirY;
  const rightY = dirX;
  return {
    x: playerX - dirX * backSimUnits + rightX * lateralSpread,
    y: playerY - dirY * backSimUnits + rightY * lateralSpread,
  };
}

export function pickBiomeWeather(biome: BiomeId, roll: number): WeatherKind {
  switch (biome) {
    case 'cavern':
    case 'thermal_abyss':
      return 'clear';
    case 'high_canopy':
    case 'sky_ledges':
      return roll < 0.52 ? 'acid_rain' : 'dense_fog';
    case 'caldera':
      // Volcanic caldera strongly favors acid rain
      return roll < 0.78 ? 'acid_rain' : 'dense_fog';
    case 'ruins':
      // Overgrown ruins leans toward acid rain
      return roll < 0.62 ? 'acid_rain' : 'dense_fog';
    case 'fernglade':
      // Misty fernglade strongly favors dense fog
      return roll < 0.72 ? 'dense_fog' : 'acid_rain';
    case 'glacier':
      // Frozen glacier favors dense biting fog and occasional freezing acid drizzle
      return roll < 0.82 ? 'dense_fog' : 'acid_rain';
    case 'canopy':
    default:
      // Emerald canopy has balanced fog and occasional acid rain
      return roll < 0.58 ? 'dense_fog' : 'acid_rain';
  }
}

export function getSubterraneanWeatherLabel(biomeId: BiomeId): string {
  return biomeId === 'thermal_abyss' ? 'Thermal Embers' : 'Subterranean Spores';
}

export function getSkyWeatherLabel(
  weather: WeatherKind,
  intensity: number,
  windGustActive: boolean,
  inOverhang: boolean
): string {
  if (inOverhang) return 'Sheltered Overhang';
  if (intensity > 0.08) {
    if (weather === 'acid_rain') return 'Acid Squall';
    if (weather === 'dense_fog') return 'Cloud Mist';
  }
  return windGustActive ? 'Highland Gale' : 'Sunlit Tradewinds';
}

export interface WeatherModifiers {
  moveSpeedMultiplier: number;
  visibilityFogAlpha: number;
  rainTintAlpha: number;
  label: string;
}

export function getWeatherModifiers(weather: WeatherKind, intensity: number): WeatherModifiers {
  const t = clamp(intensity, 0, 1);
  if (weather === 'acid_rain') {
    return {
      moveSpeedMultiplier: 1 - 0.14 * t,
      visibilityFogAlpha: 0.1 * t,
      rainTintAlpha: 0.09 * t,
      label: 'Acid Rain',
    };
  }
  if (weather === 'dense_fog') {
    return {
      moveSpeedMultiplier: 1 - 0.06 * t,
      visibilityFogAlpha: 0.62 * t,
      rainTintAlpha: 0,
      label: 'Dense Fog',
    };
  }
  return {
    moveSpeedMultiplier: 1,
    visibilityFogAlpha: 0,
    rainTintAlpha: 0,
    label: 'Clear',
  };
}

// ---------------------------------------------------------------------------
// Monstrous Wings — the wing forelimb's Wing Glide capability
// ---------------------------------------------------------------------------

/** How high above the ground a wing-glide can start (the plain canopy glide needs 35). */
export const WING_GLIDE_MIN_HEIGHT = 8;
/** Gravity while wing-gliding (the plain canopy glide uses 190). */
export const WING_GLIDE_FALL_ACCEL = 150;
/** Fastest a wing-glide can sink (the plain canopy glide caps the sink at 85). */
export const WING_GLIDE_MAX_FALL_SPEED = 40;
/** Forward speed bonus while wing-gliding (the plain canopy glide gives 1.28). */
export const WING_GLIDE_SPEED_MULT = 1.55;
/** Upward launch speed of one wing beat. */
export const WING_FLAP_IMPULSE = 85;
/** Seconds between wing beats. */
export const WING_FLAP_COOLDOWN = 1.6;

// ---------------------------------------------------------------------------
// The Prime's wind tongue (the Apex Dreadgorgon's telegraphed dash)
// ---------------------------------------------------------------------------

/** Seconds the wind tongue gathers (the telegraphed charge) before the dash. */
export const WIND_DASH_WINDUP_SECONDS = 0.62;
/** Seconds the dash itself lasts. */
export const WIND_DASH_LUNGE_SECONDS = 0.4;
/** Ground speed of the dash, in world units per second. */
export const WIND_DASH_SPEED = 620;
/** Fraction of the Prime's normal slam damage dealt by the dash. */
export const WIND_DASH_DAMAGE_MULT = 0.65;
/** Knockback applied on a wind-dash hit. */
export const WIND_DASH_KNOCKBACK = 380;
/** Extra hit radius beyond the two bodies for the dash contact test. */
export const WIND_DASH_HIT_PADDING = 14;
/** How long she is left open after the dash: a miss, then a hit. */
export const WIND_DASH_RECOVER_SECONDS = 1.35;
export const WIND_DASH_RECOVER_HIT_SECONDS = 1.5;
/** Mid-range band where she chooses between the brood fan and the wind dash. */
export const WIND_DASH_MIN_RANGE = 120;
export const WIND_DASH_MAX_RANGE = 460;

// ---------------------------------------------------------------------------
// Site-501 lab voices (surviving professors' voices carrying in the ruins)
// ---------------------------------------------------------------------------

/** Within this distance of Site-501 the lab's surviving voices can be heard. */
export const LAB_VOICE_RADIUS = 620;
/** Closest a voice is heard at full strength. */
export const LAB_VOICE_FULL_DISTANCE = 70;
/** Beyond full-distance + this, the voice has faded to its quietest. */
export const LAB_VOICE_FADE_RANGE = 460;

/**
 * Stereo position for a sound at (dx, dy) from the listener, relative to where
 * the listener is facing (radians). -1 hard left, 0 ahead/behind, +1 hard right.
 */
export function computeVoicePan(playerAngle: number, dx: number, dy: number): number {
  const worldAngle = Math.atan2(dy, dx);
  const rel = Math.atan2(Math.sin(worldAngle - playerAngle), Math.cos(worldAngle - playerAngle));
  return Math.max(-0.9, Math.min(0.9, Math.sin(rel) * 0.95));
}

/** 0 within LAB_VOICE_FULL_DISTANCE, rising smoothly to 1 at LAB_VOICE_FADE_RANGE and beyond. */
export function computeVoiceDistance(dist: number): number {
  return Math.max(0, Math.min(1, (dist - LAB_VOICE_FULL_DISTANCE) / LAB_VOICE_FADE_RANGE));
}

// ---------------------------------------------------------------------------
// The matriarch's vitality: a bigger health pool, out-of-combat regeneration
// and richer food healing (the run is long; these keep a careful player alive).
// ---------------------------------------------------------------------------

/** Seconds after the last hit before out-of-combat health regeneration starts. */
export const HEALTH_REGEN_DELAY_SECONDS = 2.5;
/** Out-of-combat regeneration as a share of max health per second. */
export const HEALTH_REGEN_PCT_PER_SECOND = 0.025;
/** Flat out-of-combat regeneration on top of the share, HP per second. */
export const HEALTH_REGEN_FLAT_PER_SECOND = 2;
/** Hunger must be above this for the matriarch to knit back together. */
export const HEALTH_REGEN_MIN_HUNGER = 5;
/** Multiplier on the health restored by eaten food / carcasses. */
export const FOOD_HEAL_MULT = 1.6;

export interface RegenStepInput {
  hp: number;
  maxHp: number;
  hunger: number;
  /** Seconds since the matriarch last took a hit. */
  sinceHurt: number;
  dt: number;
}

export interface RegenStepOutput {
  hp: number;
  regenerating: boolean;
  /** HP per second currently being restored (0 when not regenerating). */
  ratePerSec: number;
}

/**
 * Out-of-combat health regeneration (pure, used by the engine and pinned by
 * tests). After HEALTH_REGEN_DELAY_SECONDS without a hit — and while not
 * starving — the matriarch heals maxHp × HEALTH_REGEN_PCT_PER_SECOND plus
 * HEALTH_REGEN_FLAT_PER_SECOND each second, capped at maxHp.
 */
export function stepOutOfCombatRegen(input: RegenStepInput): RegenStepOutput {
  const { hp, maxHp, hunger, sinceHurt, dt } = input;
  if (hp <= 0 || hp >= maxHp || hunger <= HEALTH_REGEN_MIN_HUNGER || sinceHurt < HEALTH_REGEN_DELAY_SECONDS) {
    return { hp, regenerating: false, ratePerSec: 0 };
  }
  const ratePerSec = maxHp * HEALTH_REGEN_PCT_PER_SECOND + HEALTH_REGEN_FLAT_PER_SECOND;
  return { hp: Math.min(maxHp, hp + ratePerSec * dt), regenerating: true, ratePerSec };
}

// ---------------------------------------------------------------------------
// The Gigantic Ultra (the ultra titan that wakes after the Prime, or late)
// ---------------------------------------------------------------------------

/** The Ultra's health is this many times the matriarch's maximum health when it wakes. */
export const ULTRA_HEALTH_MULT = 3;
/** Seconds into the run after which the Ultra can wake (once no other boss is alive). */
export const ULTRA_SPAWN_LATE_SECONDS = 160;
/** Seconds after the Prime is slain that the Ultra wakes. */
export const ULTRA_SPAWN_AFTER_PRIME_SECONDS = 12;
/** Ring radius (from the player) at which the Ultra appears. */
export const ULTRA_SPAWN_RING = 520;

// ---------------------------------------------------------------------------
// The Jungle Campsite: human campers, livestreamers and adventure hunters
// ---------------------------------------------------------------------------

/** Humans wake when the player comes within this distance of the camp. */
export const CAMP_SPAWN_RADIUS = 940;
/** Campers startle and vloggers start filming when the player is this close. */
export const CAMP_SIGHT_RADIUS = 470;
/** Bored campers / vloggers chatter among themselves within this radius of the player. */
export const CAMP_CHATTER_RADIUS = 520;
/** Campers bolt when the player is this close. */
export const CAMPER_PANIC_RADIUS = 200;
/** Cornered campers stop and cower inside this radius. */
export const CAMPER_CORNER_RADIUS = 72;
/** A vlogger backs away while filming if the player closes inside this radius. */
export const VLOGGER_FILM_BACKOFF = 155;
/** A filming vlogger drifts closer when the player is farther than this (but still in sight). */
export const VLOGGER_FILM_APPROACH = 340;
/** Adventure hunters "find the weird creature" when the player is within this distance (not an egg). */
export const ADVENTURER_SIGHT_RADIUS = 360;
/** The beat of disbelief between spotting the creature and turning hostile. */
export const ADVENTURER_DISCOVER_DELAY = 0.85;
/** An alerted hunter takes shots up to this range; closer than KEEP_DISTANCE it backs away. */
export const ADVENTURER_COMBAT_RANGE = 380;
export const ADVENTURER_KEEP_DISTANCE = 185;
/** Rifle shot: damage, projectile speed, aim wind-up, shot cadence and knockback. */
export const ADVENTURER_SHOT_DAMAGE = 14;
export const ADVENTURER_SHOT_SPEED = 560;
export const ADVENTURER_SHOT_WINDUP = 0.55;
export const ADVENTURER_SHOT_COOLDOWN = 1.65;
export const ADVENTURER_SHOT_KNOCKBACK = 120;
/** Alert added once when a hunter calls the weird creature in. */
export const ADVENTURER_DISCOVERY_ALERT = 15;
/** Alert ticked per live camera per second while the stream stays on the matriarch. */
export const LIVESTREAM_ALERT_PER_CAMERA_SEC = 0.55;
/** Viewers at go-live, plus per-camera growth: base per second + share of the current audience. */
export const LIVESTREAM_START_VIEWERS = 240;
export const LIVESTREAM_VIEWERS_PER_CAMERA = 95;
export const LIVESTREAM_VIEWER_GROWTH = 0.05;
/** Viewer milestones (1K, 5K, 15K) and the alert burst each one triggers. */
export const LIVESTREAM_VIEWER_MILESTONES = [1000, 5000, 15000] as const;
export const LIVESTREAM_MILESTONE_ALERT = [10, 16, 25] as const;
/** Peak viewers needed for "the clip is out" to still alert the Expedition after the feed dies. */
export const LIVESTREAM_CLIP_OUT_VIEWERS = 1000;
export const LIVESTREAM_CLIP_OUT_ALERT = 12;
/** Grace seconds without a live camera before the feed reads "signal lost"; then how long until it ends. */
export const LIVESTREAM_LOST_GRACE = 2.5;
export const LIVESTREAM_ENDED_LINGER = 4.5;