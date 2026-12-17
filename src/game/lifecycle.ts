/**
 * The matriarch's lifecycle: a run starts as an egg and grows through a larval
 * ladder into the adult Xenogorgon, then into a committed apex form.
 *
 *   egg → facehugger → cocoon → nymph → juvenile → matriarch → apex
 *
 * The first three stages are the larval arc (the worm, its pupation, and the
 * six-legged nymph), which is the Xenogorgon answer to the other project's
 * egg → cocoon → morph run. Growth is driven by biomass actually earned during
 * the run (spending it on upgrades does not slow growth); the cocoon is a short
 * timed pupation, and the last step — Apex — is earned by committing to a lineage
 * in evolution.ts.
 *
 * Pure data and pure helpers: no game state, no rendering.
 */

import type { AffinityPath } from './evolution';

export type LifeStage = 'egg' | 'facehugger' | 'cocoon' | 'nymph' | 'juvenile' | 'matriarch' | 'apex';

export type StageAbility =
  | 'move'
  | 'slash'
  | 'breath'
  | 'acid'
  | 'roar'
  | 'leap'
  | 'latch'
  | 'layEggs'
  | 'buildNest'
  | 'switchView';

/** Which hand-built 3D body the engine should show for this stage. */
export type LifeBody = 'egg' | 'facehugger' | 'cocoon' | 'nymph' | 'matriarch';

export interface LifeStageDef {
  id: LifeStage;
  name: string;
  blurb: string;
  body: LifeBody;
  /** Body size, as a fraction of the adult matriarch's radius (used by the adult mesh only). */
  radiusScale: number;
  /** Health before evolution bonuses are added. */
  hpBase: number;
  /** Movement speed, as a fraction of the adult matriarch's. */
  speedScale: number;
  /** Claw/bite damage and reach, as fractions of the adult matriarch's. */
  slashDamageScale: number;
  rangeScale: number;
  /** Eye and look-at height in metres, used by the camera for the small bodies. */
  eyeHeight: number;
  /** Lifetime biomass this stage opens at. */
  startsAtBiomass: number;
  /** Lifetime biomass needed to grow out of this stage; null when growth is not biomass-driven. */
  growAtBiomass: number | null;
  abilities: Record<StageAbility, boolean>;
}

const NO_ABILITIES: Record<StageAbility, boolean> = {
  move: false,
  slash: false,
  breath: false,
  acid: false,
  roar: false,
  leap: false,
  latch: false,
  layEggs: false,
  buildNest: false,
  switchView: false,
};

const withAbilities = (...allowed: StageAbility[]): Record<StageAbility, boolean> => {
  const next = { ...NO_ABILITIES };
  for (const key of allowed) next[key] = true;
  return next;
};

export const LIFE_STAGES: Record<LifeStage, LifeStageDef> = {
  egg: {
    id: 'egg',
    name: 'Egg',
    blurb: 'A warm clutch in the clearing. Nothing to do but hatch.',
    body: 'egg',
    radiusScale: 0.28,
    hpBase: 80,
    speedScale: 0,
    slashDamageScale: 0,
    rangeScale: 0.4,
    eyeHeight: 0.35,
    startsAtBiomass: 0,
    growAtBiomass: null,
    abilities: withAbilities(),
  },
  facehugger: {
    id: 'facehugger',
    name: 'Facehugger',
    blurb:
      'A blind, spider-limbed larva with a clamping mouth and sticky under-setae. It hugs a living face, and pupates inside the host it held.',
    body: 'facehugger',
    radiusScale: 0.31,
    hpBase: 100,
    speedScale: 0.85,
    slashDamageScale: 0.45,
    rangeScale: 0.6,
    eyeHeight: 0.4,
    startsAtBiomass: 0,
    growAtBiomass: 20,
    abilities: withAbilities('move', 'slash', 'latch'),
  },
  cocoon: {
    id: 'cocoon',
    name: 'Cocoon',
    blurb:
      'Pupating — inside a host if it can hold one, otherwise on the ground. Shelled, immobile, and now able to lay a brood clutch.',
    body: 'cocoon',
    radiusScale: 0.35,
    hpBase: 130,
    speedScale: 0,
    slashDamageScale: 0,
    rangeScale: 0.5,
    eyeHeight: 0.5,
    startsAtBiomass: 20,
    growAtBiomass: null,
    abilities: withAbilities('layEggs'),
  },
  nymph: {
    id: 'nymph',
    name: 'Nymph',
    blurb: 'Six legs, a hard little head, and acid glands that have just come in.',
    body: 'nymph',
    radiusScale: 0.55,
    hpBase: 170,
    speedScale: 1.1,
    slashDamageScale: 0.7,
    rangeScale: 0.8,
    eyeHeight: 0.62,
    startsAtBiomass: 20,
    growAtBiomass: 60,
    abilities: withAbilities('move', 'slash', 'acid', 'layEggs'),
  },
  juvenile: {
    id: 'juvenile',
    name: 'Juvenile',
    blurb: 'Old enough to breathe fire, too young to build a nest.',
    body: 'matriarch',
    radiusScale: 0.85,
    hpBase: 210,
    speedScale: 1.06,
    slashDamageScale: 0.85,
    rangeScale: 0.9,
    eyeHeight: 1.2,
    startsAtBiomass: 60,
    growAtBiomass: 130,
    abilities: withAbilities('move', 'slash', 'breath', 'acid', 'layEggs', 'switchView'),
  },
  matriarch: {
    id: 'matriarch',
    name: 'Matriarch',
    blurb: 'The full Xenogorgon: acid, roar, leap, a nest and a brood of her own.',
    body: 'matriarch',
    radiusScale: 1,
    hpBase: 240,
    speedScale: 1,
    slashDamageScale: 1,
    rangeScale: 1,
    eyeHeight: 1.48,
    startsAtBiomass: 130,
    growAtBiomass: null,
    abilities: withAbilities(
      'move',
      'slash',
      'breath',
      'acid',
      'roar',
      'leap',
      'layEggs',
      'buildNest',
      'switchView'
    ),
  },
  apex: {
    id: 'apex',
    name: 'Apex',
    blurb: 'A lineage committed and its form taken. The end of the lifecycle.',
    body: 'matriarch',
    radiusScale: 1,
    hpBase: 240,
    speedScale: 1,
    slashDamageScale: 1,
    rangeScale: 1,
    eyeHeight: 1.48,
    startsAtBiomass: 130,
    growAtBiomass: null,
    abilities: withAbilities(
      'move',
      'slash',
      'breath',
      'acid',
      'roar',
      'leap',
      'layEggs',
      'buildNest',
      'switchView'
    ),
  },
};

/** Stage order from birth to the end of the lifecycle. */
export const LIFE_STAGE_ORDER: LifeStage[] = [
  'egg',
  'facehugger',
  'cocoon',
  'nymph',
  'juvenile',
  'matriarch',
  'apex',
];

/** How long the facehugger must hold a living host before it pupates inside it. */
export const GESTATION_SECONDS = 4.5;
/** Biomass awarded for a successful gestation burst out of a host, on top of the kill. */
export const GESTATION_BONUS_BIOMASS = 12;
/** The larval arc, which is the only part of the ladder that can hug a face. */
export const LATCHING_STAGES: LifeStage[] = ['facehugger'];

/** Seconds from the start of a run to the hatch, if the player never helps. */
export const EGG_HATCH_SECONDS = 6;
/** Seconds shaved off the hatch timer by each prompt (key press or click). */
export const EGG_HATCH_PROMPT_SECONDS = 0.4;
/** The hatch cannot be rushed past this, so the egg is always a short beat. */
export const EGG_HATCH_MIN_SECONDS = 1.2;

/** How long the pupation lasts before the nymph breaks out. */
export const COCOON_SECONDS = 5;
/** How much damage the cocoon shell shrugs off (it is a resting stage, not a fight). */
export const COCOON_DAMAGE_REDUCTION = 0.85;

export function getLifeStageDef(stage: LifeStage): LifeStageDef {
  return LIFE_STAGES[stage];
}

export function stageCanUse(stage: LifeStage, ability: StageAbility): boolean {
  return LIFE_STAGES[stage].abilities[ability];
}

export function nextLifeStage(stage: LifeStage): LifeStage | null {
  const index = LIFE_STAGE_ORDER.indexOf(stage);
  if (index < 0 || index >= LIFE_STAGE_ORDER.length - 1) return null;
  return LIFE_STAGE_ORDER[index + 1];
}

export function lifeStageIndex(stage: LifeStage): number {
  return LIFE_STAGE_ORDER.indexOf(stage);
}

export function isLaterStage(candidate: LifeStage, current: LifeStage): boolean {
  return lifeStageIndex(candidate) > lifeStageIndex(current);
}

/**
 * Which stage a run has grown into from biomass alone. The egg and the cocoon are
 * never derived here — they are reached by the hatch prompt and by the timed
 * pupation — and Apex is earned through evolution, not biomass.
 */
export function stageForBiomass(earned: number, apexReached: boolean): LifeStage {
  if (apexReached) return 'apex';
  if (!Number.isFinite(earned)) {
    // Infinity means "earned without limit" — fully grown. NaN and negatives mean nothing earned yet.
    return earned === Infinity ? 'matriarch' : 'facehugger';
  }
  if (earned <= 0) return 'facehugger';
  if (earned >= 130) return 'matriarch';
  if (earned >= 60) return 'juvenile';
  if (earned >= 20) return 'nymph';
  return 'facehugger';
}

export function stageProgress(
  earned: number,
  stage: LifeStage
): { current: number; next: number | null; ratio: number } {
  const def = LIFE_STAGES[stage];
  if (def.growAtBiomass === null) {
    return { current: earned, next: null, ratio: 1 };
  }
  const start = def.startsAtBiomass;
  const span = Math.max(1, def.growAtBiomass - start);
  const ratio = Math.max(0, Math.min(1, (earned - start) / span));
  return { current: earned, next: def.growAtBiomass, ratio };
}

// ---------------------------------------------------------------------------
// Selection-based evolution
//
// Three moments in a run ask which form to take instead of handing out one look:
//   • facehugger — once the larva has done a little hunting (biomass gate)
//   • cocoon     — the moment it begins to pupate
//   • nymph      — the moment it breaks out; this is also the lineage commitment
//
// A form changes that stage's body, stats and one passive, and its effects carry
// forward as modifiers. The adult body stays the Xenogorgon, so choices multiply
// stats and passives rather than art.
// ---------------------------------------------------------------------------

export type StageFormId =
  | 'clasper'
  | 'skitter'
  | 'brood_sac'
  | 'iron_sac'
  | 'pyre_nymph'
  | 'stalker_nymph'
  | 'brood_nymph';

export interface StageStatMods {
  hpScale?: number;
  speedScale?: number;
  slashScale?: number;
  rangeScale?: number;
}

/** Passive numbers the engine reads by name. All are multipliers unless noted. */
export interface StageFormPassive {
  latchHoldScale?: number;
  gestationScale?: number;
  latchRangeScale?: number;
  drainIntervalScale?: number;
  stealthCling?: boolean;
  broodCapBonus?: number;
  clutchEggs?: number;
  cocoonDamageReduction?: number;
  /** Flat damage dealt to nearby creatures when the cocoon bursts. */
  burstShockwave?: number;
  acidCooldownScale?: number;
  acidDamageScale?: number;
}

export interface StageFormDef {
  id: StageFormId;
  stage: LifeStage;
  name: string;
  blurb: string;
  /** Body variant handed to the model builder; 'base' reuses the stage's plain body. */
  body: StageFormId | 'base';
  statMods: StageStatMods;
  passive: StageFormPassive;
  /** Multiplies how fast this form earns each lineage's affinity (1 = normal). */
  affinityBias: Partial<Record<AffinityPath, number>>;
  /** Nymph forms commit the run to a lineage. */
  lineage?: AffinityPath;
  /** Which lineage's play makes this option the recommended pick. */
  recommends: AffinityPath;
}

export const STAGE_FORMS: Record<StageFormId, StageFormDef> = {
  clasper: {
    id: 'clasper',
    stage: 'facehugger',
    name: 'Clasper',
    blurb: 'Thick limbs and a long tail coil. Holds a host far longer, pupates faster, and clings to cover unseen.',
    body: 'clasper',
    statMods: { speedScale: 0.9, hpScale: 1.15, slashScale: 1.1 },
    passive: { latchHoldScale: 1.5, gestationScale: 0.75, latchRangeScale: 1.15, stealthCling: true },
    affinityBias: { brood: 1.25 },
    recommends: 'brood',
  },
  skitter: {
    id: 'skitter',
    stage: 'facehugger',
    name: 'Skitter',
    blurb: 'Narrow and long-legged. Faster across the ground, quicker to drain a host, but a shorter reach.',
    body: 'skitter',
    statMods: { speedScale: 1.25, hpScale: 0.85, slashScale: 1.15 },
    passive: { latchRangeScale: 0.8, drainIntervalScale: 0.7, gestationScale: 1.1 },
    affinityBias: { mobility: 1.25 },
    recommends: 'mobility',
  },
  brood_sac: {
    id: 'brood_sac',
    stage: 'cocoon',
    name: 'Brood Sac',
    blurb: 'An egg-studded cluster. Raises the swarm ceiling by two and lays a double clutch.',
    body: 'brood_sac',
    statMods: { hpScale: 1.05 },
    passive: { broodCapBonus: 2, clutchEggs: 2 },
    affinityBias: { brood: 1.15 },
    recommends: 'brood',
  },
  iron_sac: {
    id: 'iron_sac',
    stage: 'cocoon',
    name: 'Iron Chrysalis',
    blurb: 'A dark ridged shell with almost nothing getting through it. Bursts outward in a shockwave.',
    body: 'iron_sac',
    statMods: { hpScale: 1.15 },
    passive: { cocoonDamageReduction: 0.92, burstShockwave: 26 },
    affinityBias: { thermal: 1.15 },
    recommends: 'thermal',
  },
  pyre_nymph: {
    id: 'pyre_nymph',
    stage: 'nymph',
    name: 'Pyre Nymph',
    blurb: 'Heat sacs along the back and glowing vents. Commits the run to the thermal lineage; acid comes faster and bites harder.',
    body: 'pyre_nymph',
    statMods: { slashScale: 1.05 },
    passive: { acidCooldownScale: 0.75, acidDamageScale: 1.15 },
    affinityBias: { thermal: 1.25 },
    lineage: 'thermal',
    recommends: 'thermal',
  },
  stalker_nymph: {
    id: 'stalker_nymph',
    stage: 'nymph',
    name: 'Stalker Nymph',
    blurb: 'Hooked feet and wing buds. Commits the run to the mobility lineage; faster on the ground and quicker with its claws.',
    body: 'stalker_nymph',
    statMods: { speedScale: 1.12, slashScale: 1.1 },
    passive: {},
    affinityBias: { mobility: 1.25 },
    lineage: 'mobility',
    recommends: 'mobility',
  },
  brood_nymph: {
    id: 'brood_nymph',
    stage: 'nymph',
    name: 'Brood Nymph',
    blurb: 'A swollen abdomen under new plating. Commits the run to the brood lineage; the swarm has more room and you can lay from the nymph stage onward.',
    body: 'brood_nymph',
    statMods: { hpScale: 1.08 },
    passive: { broodCapBonus: 1, clutchEggs: 1 },
    affinityBias: { brood: 1.25 },
    lineage: 'brood',
    recommends: 'brood',
  },
};

/** Biomass the larva must have earned before the facehugger form is offered. */
export const FACEHUGGER_CHOICE_BIOMASS = 10;

export function getStageForm(id: StageFormId): StageFormDef {
  return STAGE_FORMS[id];
}

export function formsForStage(stage: LifeStage): StageFormDef[] {
  return Object.values(STAGE_FORMS).filter((form) => form.stage === stage);
}

export function stageHasForms(stage: LifeStage): boolean {
  return formsForStage(stage).length > 0;
}

/** Whether a stage opens its choice on entry, or waits for a little hunting first. */
export function stageChoosesOnEntry(stage: LifeStage): boolean {
  return stage === 'cocoon' || stage === 'nymph';
}

export function lineageFormFor(path: AffinityPath): StageFormDef | null {
  return formsForStage('nymph').find((form) => form.lineage === path) ?? null;
}
