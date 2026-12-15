import { EGG_HATCH_TIME, MAX_BROOD_TOTAL, SLASH_RANGE } from './rules';
import type { EvolvedForm } from './types';

export type CrestStyle = 'swept' | 'crown' | 'razor' | 'spire';
export type ClawStyle = 'triple' | 'scythe' | 'crusher';
export type MawState = 'closed' | 'splayed' | 'open';
export type BroodSacContents = 'empty' | 'egg_sac' | 'hatching';
export type EggTextureStyle = 'smooth' | 'veined' | 'crystalline';
export type ForelimbType = 'raptorial_2finger' | 'legacy' | 'monstrous_wings';
export type HindLegType = 'digitigrade' | 'plantigrade';
export type NonSlipPadTexture = 'ridged' | 'hex' | 'suction';
export type EvolutionCategory = 'Thermal/Offense' | 'Mobility/Stealth' | 'Brood/Armor';

export type EvolutionUpgradeId =
  | 'thermalBranch'
  | 'mobilityBranch'
  | 'broodBranch'
  | 'broodSpeed'
  | 'broodDps'
  | 'broodCap'
  | 'bodyGrowth'
  | 'thermalOverdrive'
  | 'glacierLeap'
  | 'spikedCarapace'
  | 'broodVariant';

export interface CharacterFeatures {
  dorsalSpines: boolean;
  thermalSac: boolean;
  chitinPlates: boolean;
  shoulderPlates: boolean;
  wingFins: boolean;
  tailBarb: boolean;
  mandibles: boolean;
}

export interface FaceAnatomicalConfig {
  mawState: MawState;
  mawOpenAmount: number; // 0 = closed, 0.5 = splayed, 1 = fully open
  crestScale: number;
  crestFeathering: number;
  finScale: number;
  finColor: string;
  finAngle: number; // 0 = folded, 1 = flared wide
  eyeSize: number;
  eyeDepth: number;
  pupilColor: string;
  headCrown: boolean;
  longNeck: boolean;
}

export interface MidBodyAnatomicalConfig {
  enabled: boolean;
  segmentLength: number;
  shortArmsEnabled: boolean;
  shortArmLength: number;
  shortArmHandScale: number;
  shortArmClawSharpness: number;
}

export interface TorsoAnatomicalConfig {
  ribMembraneVisible: boolean;
  ribMembraneColor: string;
  dorsalSpikeDensity: number; // 2..10
  dorsalSpikeLength: number;
  dorsalSpikeCurve: number;
  spiderLimbsCount: 4 | 6 | 8;
  spiderLimbLength: number;
  spiderLimbArticulation: number;
}

export interface AbdomenAnatomicalConfig {
  widenAbdomen: boolean;
  abdomenLength: number;
  broodSacScale: number;
  broodSacWidth: number;
  broodSacDepth: number;
  broodSacSymmetry: number; // -0.5 (left bias) .. 0 (symmetric) .. +0.5 (right bias)
  broodSacProximity: number; // -0.5 (rear/tailward) .. 0 (default) .. +0.5 (nearer torso)
  broodContents: BroodSacContents;
  eggColor: string;
  eggTexture: EggTextureStyle;
  rearScaleLength: number;
  rearScaleSerration: number;
  birthingSacEnabled: boolean;
  birthingSacScale: number;
  birthingSacOffset: number;
  birthingTransferActive: boolean;
}

export interface TailAnatomicalConfig {
  segmentCount: number; // 3..12
  dramaticExtension: number; // 0..1 morph target
  maceEnabled: boolean;
  knifeEndEnabled: boolean;
  maceSize: number;
  maceSpikeCount: number; // 4..16
}

export interface LimbsAnatomicalConfig {
  forelimbType: ForelimbType;
  hindLegType: HindLegType;
  nonSlipPadVisible: boolean;
  nonSlipPadTexture: NonSlipPadTexture;
}

export interface CharacterAppearance {
  bodyScale: number;
  tailScale: number;
  torsoLength: number;
  abdomenPosture: number;
  crestStyle: CrestStyle;
  clawStyle: ClawStyle;
  carapaceColor: string;
  accentColor: string;
  glowColor: string;
  features: CharacterFeatures;
  face: FaceAnatomicalConfig;
  midBody: MidBodyAnatomicalConfig;
  torso: TorsoAnatomicalConfig;
  abdomen: AbdomenAnatomicalConfig;
  tail: TailAnatomicalConfig;
  limbs: LimbsAnatomicalConfig;
}

/**
 * Which of the three lineages the matriarch is actually living. Affinity is earned
 * by playing a certain way — burning things feeds thermal, moving and leaping feeds
 * mobility, laying and hatching eggs feeds brood — and each upgrade level asks for a
 * minimum affinity in its own path before biomass alone can buy it.
 */
export type AffinityPath = 'thermal' | 'mobility' | 'brood';

export interface AffinityState {
  thermal: number;
  mobility: number;
  brood: number;
}

/** Affinity needed to buy the *next* level of an upgrade, indexed by that level. */
export const AFFINITY_REQUIREMENT_BY_LEVEL: Record<number, number> = {
  1: 0,
  2: 10,
  3: 24,
  4: 40,
};

export const AFFINITY_PATH_LABELS: Record<AffinityPath, string> = {
  thermal: 'Thermal',
  mobility: 'Mobility',
  brood: 'Brood',
};

export interface EvolutionState {
  thermalBranch: number;
  mobilityBranch: number;
  broodBranch: number;
  activeForm: EvolvedForm;
  /** The lineage committed to at the nymph stage; null before that choice. */
  lineage: AffinityPath | null;
  affinity: AffinityState;
  broodSpeed: number;
  broodDps: number;
  broodCap: number;
  bodyGrowth: number;
  thermalOverdrive: number;
  glacierLeap: number;
  spikedCarapace: number;
  broodVariant: number;
}

export type UpgradeBlockReason = 'maxed' | 'biomass' | 'affinity' | 'lineage';

export interface UpgradePurchaseResult {
  nextState: EvolutionState;
  nextBiomass: number;
  purchased: boolean;
  newlyUnlockedForm: EvolvedForm | null;
  blockedReason: UpgradeBlockReason | null;
}

export interface EvolutionUpgradeDef {
  id: EvolutionUpgradeId;
  name: string;
  category: EvolutionCategory;
  isBranchCore?: boolean;
  apexFormName?: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  formatStat: (level: number) => string;
}

export interface ComputedBroodStats {
  followSpeed: number;
  chaseSpeed: number;
  damage: number;
  droneDamage: number;
  attackCooldown: number;
  dps: number;
  maxHp: number;
  lifeSec: number;
  maxBrood: number;
  eggHatchTime: number;
  hasSpitters: boolean;
  doubleDroneEggs: boolean;
}

export interface ComputedMatriarchStats {
  evolvedForm: EvolvedForm;
  scaleMultiplier: number;
  maxHpBonus: number;
  slashDamageBonus: number;
  slashRangeBonus: number;
  slashRangeTotal: number;
  radiusMultiplier: number;
  moveSpeedMultiplier: number;
  noiseMultiplier: number;
  silentMovement: boolean;
  instantWoodDestruction: boolean;
  thermalRangeTotal: number;
  thermalConeMultiplier: number;
  thermalDamageMultiplier: number;
  puddleChance: number;
  leapUnlocked: boolean;
  leapDamageMultiplier: number;
  leapStunSec: number;
  reflectRatio: number;
  /** True when the forelimbs are the monstrous wings: they replace the claws and grant Wing Glide. */
  hasMonstrousWings: boolean;
}

export interface AppearancePreset {
  id: string;
  name: string;
  carapaceColor: string;
  accentColor: string;
  glowColor: string;
}

export const APPEARANCE_PRESETS: AppearancePreset[] = [
  {
    id: 'glacial',
    name: 'Glacial Cyan',
    carapaceColor: '#1b353e',
    accentColor: '#67e8f9',
    glowColor: '#22d3ee',
  },
  {
    id: 'venom',
    name: 'Venom Canopy',
    carapaceColor: '#193829',
    accentColor: '#a3e635',
    glowColor: '#4ade80',
  },
  {
    id: 'magma',
    name: 'Caldera Obsidian',
    carapaceColor: '#362022',
    accentColor: '#fb923c',
    glowColor: '#facc15',
  },
  {
    id: 'amethyst',
    name: 'Amethyst Stalker',
    carapaceColor: '#2e1f42',
    accentColor: '#c084fc',
    glowColor: '#f472b6',
  },
  {
    id: 'albino',
    name: 'Apex Ivory',
    carapaceColor: '#3a4a4e',
    accentColor: '#e2f5ea',
    glowColor: '#38bdf8',
  },
];

export const EVOLUTION_UPGRADES: EvolutionUpgradeDef[] = [
  {
    id: 'thermalBranch',
    name: 'Pyre-Maw Lineage',
    category: 'Thermal/Offense',
    isBranchCore: true,
    apexFormName: 'Pyre-Maw Ravager',
    description:
      'Channel volatile magma-acid glands. Tier 3 evolves into Pyre-Maw Ravager: wider glowing crest, massive thermal cone, and instant wood destruction.',
    maxLevel: 3,
    baseCost: 16,
    costStep: 12,
    formatStat: (lvl) =>
      lvl >= 3
        ? 'APEX: Pyre-Maw Ravager (Instant Wood Break)'
        : `Tier ${lvl}/3 · +${lvl * 25}% Thermal Power`,
  },
  {
    id: 'mobilityBranch',
    name: 'Stalker-Arachnid Lineage',
    category: 'Mobility/Stealth',
    isBranchCore: true,
    apexFormName: 'Stalker-Arachnid',
    description:
      'Mutate silent chitinous joints and leap tendons. Tier 3 evolves into Stalker-Arachnid: dark chitin, extra spider legs, silent footsteps, and lethal pounce.',
    maxLevel: 3,
    baseCost: 16,
    costStep: 12,
    formatStat: (lvl) =>
      lvl >= 3
        ? 'APEX: Stalker-Arachnid (Silent + 2.2x Leap)'
        : `Tier ${lvl}/3 · +${lvl * 10}% Speed & Stealth`,
  },
  {
    id: 'broodBranch',
    name: 'Brood Matriarch Lineage',
    category: 'Brood/Armor',
    isBranchCore: true,
    apexFormName: 'Brood Matriarch',
    description:
      'Reinforce dorsal plating and egg clutches. Tier 3 evolves into Brood Matriarch: heavy dorsal spikes, armored abdomen, 2 drone eggs per lay, and +55% drone damage.',
    maxLevel: 3,
    baseCost: 16,
    costStep: 12,
    formatStat: (lvl) =>
      lvl >= 3
        ? 'APEX: Brood Matriarch (Twin Drone Eggs)'
        : `Tier ${lvl}/3 · +${lvl * 20} HP · +${lvl} Max Brood`,
  },
  {
    id: 'thermalOverdrive',
    name: 'Thermal Overdrive',
    category: 'Thermal/Offense',
    description: 'Expands fire/acid breath cone, extends reach, and leaves burning caustic scorch puddles.',
    maxLevel: 3,
    baseCost: 24,
    costStep: 15,
    formatStat: (lvl) => `+${lvl * 22}% Cone · +${lvl * 40}px Range · Caustic Puddles`,
  },
  {
    id: 'glacierLeap',
    name: 'Glacier Leap / Pounce',
    category: 'Mobility/Stealth',
    description: 'Unlocks a soaring bound (Q or Space) that leaps over obstacles and stuns foes with a frost shockwave.',
    maxLevel: 3,
    baseCost: 22,
    costStep: 15,
    formatStat: (lvl) => (lvl === 0 ? 'Locked' : `Bound Leap · ${(1.2 + lvl * 0.4).toFixed(1)}s Frost Stun`),
  },
  {
    id: 'spikedCarapace',
    name: 'Spiked Carapace',
    category: 'Brood/Armor',
    description: 'Fortifies dorsal exoskeleton to reflect melee damage directly back at attacking beasts.',
    maxLevel: 3,
    baseCost: 24,
    costStep: 15,
    formatStat: (lvl) => `${lvl * 35}% Melee Damage Reflected`,
  },
  {
    id: 'broodSpeed',
    name: 'Brood & Drone Reflexes',
    category: 'Mobility/Stealth',
    description: 'Boosts hatchling and Eyeless Acoustic Drone pursuit velocity across dense terrain.',
    maxLevel: 4,
    baseCost: 18,
    costStep: 12,
    formatStat: (lvl) => `${325 + lvl * 45} px/s Chase`,
  },
  {
    id: 'broodDps',
    name: 'Venom & Acoustic Fangs',
    category: 'Thermal/Offense',
    description: 'Increases hatchling and Eyeless Drone bite damage, attack cadence, and vitality.',
    maxLevel: 4,
    baseCost: 20,
    costStep: 14,
    formatStat: (lvl) => {
      const dmg = 12 + lvl * 4;
      const cd = Math.max(0.35, 0.65 - lvl * 0.07);
      return `${(dmg / cd).toFixed(1)} DPS (${dmg} dmg)`;
    },
  },
  {
    id: 'broodCap',
    name: 'Swarm Clutch',
    category: 'Brood/Armor',
    description: 'Expands maximum active brood/drone allies and accelerates egg incubation.',
    maxLevel: 3,
    baseCost: 24,
    costStep: 16,
    formatStat: (lvl) => `${MAX_BROOD_TOTAL + lvl} Max Swarm · ${(EGG_HATCH_TIME - lvl * 0.35).toFixed(1)}s`,
  },
  {
    id: 'broodVariant',
    name: 'Spitter Mutagens',
    category: 'Brood/Armor',
    description: 'Mutates standard brood clutches to also hatch Mini Acid Spitters alongside Skirmishers.',
    maxLevel: 2,
    baseCost: 26,
    costStep: 18,
    formatStat: (lvl) => (lvl === 0 ? 'Skirmishers Only' : 'Mini Acid Spitters Unlocked'),
  },
  {
    id: 'bodyGrowth',
    name: 'Matriarch Titanism',
    category: 'Thermal/Offense',
    description: 'Expands body mass, claw reach, max vitality, and physical strike force.',
    maxLevel: 4,
    baseCost: 22,
    costStep: 14,
    formatStat: (lvl) => `+${lvl * 8}% Body · +${lvl * 15} HP · +${lvl * 6} Claw`,
  },
];

export function createDefaultAppearance(): CharacterAppearance {
  return {
    bodyScale: 1.0,
    tailScale: 1.0,
    torsoLength: 1.0,
    abdomenPosture: 0.0,
    crestStyle: 'swept',
    clawStyle: 'triple',
    carapaceColor: '#1b353e',
    accentColor: '#67e8f9',
    glowColor: '#22d3ee',
    features: {
      dorsalSpines: true,
      thermalSac: true,
      chitinPlates: false,
      shoulderPlates: false,
      wingFins: false,
      tailBarb: false,
      mandibles: false,
    },
    face: {
      mawState: 'splayed',
      mawOpenAmount: 0.45,
      crestScale: 1.05,
      crestFeathering: 0.4,
      finScale: 1.0,
      finColor: '#38bdf8',
      finAngle: 0.55,
      eyeSize: 1.0,
      eyeDepth: 0.35,
      pupilColor: '#fde047',
      headCrown: false,
      longNeck: false,
    },
    midBody: {
      enabled: true,
      segmentLength: 1.0,
      shortArmsEnabled: true,
      shortArmLength: 1.0,
      shortArmHandScale: 1.0,
      shortArmClawSharpness: 1.0,
    },
    torso: {
      ribMembraneVisible: true,
      ribMembraneColor: '#9e2a3b',
      dorsalSpikeDensity: 5,
      dorsalSpikeLength: 1.0,
      dorsalSpikeCurve: 0.32,
      spiderLimbsCount: 4,
      spiderLimbLength: 1.0,
      spiderLimbArticulation: 0.8,
    },
    abdomen: {
      widenAbdomen: false,
      abdomenLength: 1.35,
      broodSacScale: 1.05,
      broodSacWidth: 1.0,
      broodSacDepth: 1.0,
      broodSacSymmetry: 0.0,
      broodSacProximity: 0.0,
      broodContents: 'egg_sac',
      eggColor: '#38bdf8',
      eggTexture: 'veined',
      rearScaleLength: 1.0,
      rearScaleSerration: 0.45,
      birthingSacEnabled: true,
      birthingSacScale: 1.0,
      birthingSacOffset: 0.0,
      birthingTransferActive: true,
    },
    tail: {
      segmentCount: 5,
      dramaticExtension: 0.25,
      maceEnabled: true,
      knifeEndEnabled: false,
      maceSize: 1.0,
      maceSpikeCount: 8,
    },
    limbs: {
      forelimbType: 'raptorial_2finger',
      hindLegType: 'digitigrade',
      nonSlipPadVisible: true,
      nonSlipPadTexture: 'ridged',
    },
  };
}

function clampRange(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function sanitizeHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val) ? val : fallback;
}

function sanitizeNum(val: unknown, min: number, max: number, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) ? clampRange(val, min, max) : fallback;
}

export function sanitizeAppearance(raw: unknown): CharacterAppearance {
  const def = createDefaultAppearance();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Partial<CharacterAppearance>;

  const validCrest: CrestStyle[] = ['swept', 'crown', 'razor', 'spire'];
  const validClaw: ClawStyle[] = ['triple', 'scythe', 'crusher'];
  const validMaw: MawState[] = ['closed', 'splayed', 'open'];
  const validContents: BroodSacContents[] = ['empty', 'egg_sac', 'hatching'];
  const validEggTex: EggTextureStyle[] = ['smooth', 'veined', 'crystalline'];
  const validForelimb: ForelimbType[] = ['raptorial_2finger', 'legacy', 'monstrous_wings'];
  const validHindLeg: HindLegType[] = ['digitigrade', 'plantigrade'];
  const validPadTex: NonSlipPadTexture[] = ['ridged', 'hex', 'suction'];

  const rawFace = (obj.face ?? {}) as Partial<FaceAnatomicalConfig>;
  const mawState = rawFace.mawState && validMaw.includes(rawFace.mawState) ? rawFace.mawState : def.face.mawState;
  const defaultMawAmt = mawState === 'closed' ? 0 : mawState === 'open' ? 1 : 0.45;
  const mawOpenAmount = sanitizeNum(rawFace.mawOpenAmount, 0, 1, defaultMawAmt);
  const resolvedMawState: MawState =
    mawOpenAmount <= 0.18 ? 'closed' : mawOpenAmount >= 0.78 ? 'open' : 'splayed';

  const rawMid = (obj.midBody ?? {}) as Partial<MidBodyAnatomicalConfig>;
  const rawTorso = (obj.torso ?? {}) as Partial<TorsoAnatomicalConfig>;
  const rawAbdomen = (obj.abdomen ?? {}) as Partial<AbdomenAnatomicalConfig>;
  const rawTail = (obj.tail ?? {}) as Partial<TailAnatomicalConfig>;
  const rawLimbs = (obj.limbs ?? {}) as Partial<LimbsAnatomicalConfig>;

  const rawSpiderCount = rawTorso.spiderLimbsCount;
  const spiderLimbsCount: 4 | 6 | 8 =
    rawSpiderCount === 4 || rawSpiderCount === 6 || rawSpiderCount === 8
      ? rawSpiderCount
      : def.torso.spiderLimbsCount;

  return {
    bodyScale: sanitizeNum(obj.bodyScale, 0.85, 1.45, def.bodyScale),
    tailScale: sanitizeNum(obj.tailScale, 0.8, 1.8, def.tailScale),
    torsoLength: sanitizeNum(obj.torsoLength, 0.75, 1.55, def.torsoLength),
    abdomenPosture: sanitizeNum(obj.abdomenPosture, -0.35, 0.35, def.abdomenPosture),
    crestStyle: obj.crestStyle && validCrest.includes(obj.crestStyle) ? obj.crestStyle : def.crestStyle,
    clawStyle: obj.clawStyle && validClaw.includes(obj.clawStyle) ? obj.clawStyle : def.clawStyle,
    carapaceColor: sanitizeHex(obj.carapaceColor, def.carapaceColor),
    accentColor: sanitizeHex(obj.accentColor, def.accentColor),
    glowColor: sanitizeHex(obj.glowColor, def.glowColor),
    features: {
      dorsalSpines:
        typeof obj.features?.dorsalSpines === 'boolean'
          ? obj.features.dorsalSpines
          : def.features.dorsalSpines,
      thermalSac:
        typeof obj.features?.thermalSac === 'boolean'
          ? obj.features.thermalSac
          : def.features.thermalSac,
      chitinPlates:
        typeof obj.features?.chitinPlates === 'boolean'
          ? obj.features.chitinPlates
          : def.features.chitinPlates,
      shoulderPlates:
        typeof obj.features?.shoulderPlates === 'boolean'
          ? obj.features.shoulderPlates
          : def.features.shoulderPlates,
      wingFins:
        typeof obj.features?.wingFins === 'boolean'
          ? obj.features.wingFins
          : def.features.wingFins,
      tailBarb:
        typeof obj.features?.tailBarb === 'boolean'
          ? obj.features.tailBarb
          : def.features.tailBarb,
      mandibles:
        typeof obj.features?.mandibles === 'boolean'
          ? obj.features.mandibles
          : def.features.mandibles,
    },
    face: {
      mawState: resolvedMawState,
      mawOpenAmount,
      crestScale: sanitizeNum(rawFace.crestScale, 0.5, 1.8, def.face.crestScale),
      crestFeathering: sanitizeNum(rawFace.crestFeathering, 0, 1, def.face.crestFeathering),
      finScale: sanitizeNum(rawFace.finScale, 0.4, 1.8, def.face.finScale),
      finColor: sanitizeHex(rawFace.finColor, def.face.finColor),
      finAngle: sanitizeNum(rawFace.finAngle, 0, 1, def.face.finAngle),
      eyeSize: sanitizeNum(rawFace.eyeSize, 0.5, 2.0, def.face.eyeSize),
      eyeDepth: sanitizeNum(rawFace.eyeDepth, 0, 1, def.face.eyeDepth),
      pupilColor: sanitizeHex(rawFace.pupilColor, def.face.pupilColor),
      headCrown: typeof rawFace.headCrown === 'boolean' ? rawFace.headCrown : def.face.headCrown,
      longNeck: typeof rawFace.longNeck === 'boolean' ? rawFace.longNeck : def.face.longNeck,
    },
    midBody: {
      enabled: typeof rawMid.enabled === 'boolean' ? rawMid.enabled : def.midBody.enabled,
      segmentLength: sanitizeNum(rawMid.segmentLength, 0.6, 1.6, def.midBody.segmentLength),
      shortArmsEnabled:
        typeof rawMid.shortArmsEnabled === 'boolean'
          ? rawMid.shortArmsEnabled
          : def.midBody.shortArmsEnabled,
      shortArmLength: sanitizeNum(rawMid.shortArmLength, 0.5, 1.6, def.midBody.shortArmLength),
      shortArmHandScale: sanitizeNum(rawMid.shortArmHandScale, 0.6, 1.7, def.midBody.shortArmHandScale),
      shortArmClawSharpness: sanitizeNum(
        rawMid.shortArmClawSharpness,
        0.3,
        1.8,
        def.midBody.shortArmClawSharpness
      ),
    },
    torso: {
      ribMembraneVisible:
        typeof rawTorso.ribMembraneVisible === 'boolean'
          ? rawTorso.ribMembraneVisible
          : def.torso.ribMembraneVisible,
      ribMembraneColor: sanitizeHex(rawTorso.ribMembraneColor, def.torso.ribMembraneColor),
      dorsalSpikeDensity: Math.round(
        sanitizeNum(rawTorso.dorsalSpikeDensity, 2, 10, def.torso.dorsalSpikeDensity)
      ),
      dorsalSpikeLength: sanitizeNum(rawTorso.dorsalSpikeLength, 0.4, 1.8, def.torso.dorsalSpikeLength),
      dorsalSpikeCurve: sanitizeNum(rawTorso.dorsalSpikeCurve, -0.5, 0.9, def.torso.dorsalSpikeCurve),
      spiderLimbsCount,
      spiderLimbLength: sanitizeNum(rawTorso.spiderLimbLength, 0.6, 1.7, def.torso.spiderLimbLength),
      spiderLimbArticulation: sanitizeNum(
        rawTorso.spiderLimbArticulation,
        0.2,
        1.4,
        def.torso.spiderLimbArticulation
      ),
    },
    abdomen: {
      widenAbdomen:
        typeof rawAbdomen.widenAbdomen === 'boolean'
          ? rawAbdomen.widenAbdomen
          : def.abdomen.widenAbdomen,
      abdomenLength: sanitizeNum(rawAbdomen.abdomenLength, 0.8, 2.2, def.abdomen.abdomenLength),
      broodSacScale: sanitizeNum(rawAbdomen.broodSacScale, 0.7, 1.6, def.abdomen.broodSacScale),
      broodSacWidth: sanitizeNum(rawAbdomen.broodSacWidth, 0.55, 1.85, def.abdomen.broodSacWidth),
      broodSacDepth: sanitizeNum(rawAbdomen.broodSacDepth, 0.55, 1.85, def.abdomen.broodSacDepth),
      broodSacSymmetry: sanitizeNum(
        rawAbdomen.broodSacSymmetry,
        -0.5,
        0.5,
        def.abdomen.broodSacSymmetry
      ),
      broodSacProximity: sanitizeNum(
        rawAbdomen.broodSacProximity,
        -0.5,
        0.5,
        def.abdomen.broodSacProximity
      ),
      broodContents:
        rawAbdomen.broodContents && validContents.includes(rawAbdomen.broodContents)
          ? rawAbdomen.broodContents
          : def.abdomen.broodContents,
      eggColor: sanitizeHex(rawAbdomen.eggColor, def.abdomen.eggColor),
      eggTexture:
        rawAbdomen.eggTexture && validEggTex.includes(rawAbdomen.eggTexture)
          ? rawAbdomen.eggTexture
          : def.abdomen.eggTexture,
      rearScaleLength: sanitizeNum(rawAbdomen.rearScaleLength, 0.5, 1.8, def.abdomen.rearScaleLength),
      rearScaleSerration: sanitizeNum(
        rawAbdomen.rearScaleSerration,
        0,
        1,
        def.abdomen.rearScaleSerration
      ),
      birthingSacEnabled:
        typeof rawAbdomen.birthingSacEnabled === 'boolean'
          ? rawAbdomen.birthingSacEnabled
          : def.abdomen.birthingSacEnabled,
      birthingSacScale: sanitizeNum(
        rawAbdomen.birthingSacScale,
        0.65,
        1.65,
        def.abdomen.birthingSacScale
      ),
      birthingSacOffset: sanitizeNum(
        rawAbdomen.birthingSacOffset,
        -0.4,
        0.4,
        def.abdomen.birthingSacOffset
      ),
      birthingTransferActive:
        typeof rawAbdomen.birthingTransferActive === 'boolean'
          ? rawAbdomen.birthingTransferActive
          : def.abdomen.birthingTransferActive,
    },
    tail: {
      segmentCount: Math.round(sanitizeNum(rawTail.segmentCount, 3, 12, def.tail.segmentCount)),
      dramaticExtension: sanitizeNum(rawTail.dramaticExtension, 0, 1, def.tail.dramaticExtension),
      maceEnabled: typeof rawTail.maceEnabled === 'boolean' ? rawTail.maceEnabled : def.tail.maceEnabled,
      knifeEndEnabled:
        typeof rawTail.knifeEndEnabled === 'boolean'
          ? rawTail.knifeEndEnabled
          : def.tail.knifeEndEnabled,
      maceSize: sanitizeNum(rawTail.maceSize, 0.5, 1.8, def.tail.maceSize),
      maceSpikeCount: Math.round(
        sanitizeNum(rawTail.maceSpikeCount, 4, 16, def.tail.maceSpikeCount)
      ),
    },
    limbs: {
      forelimbType:
        rawLimbs.forelimbType && validForelimb.includes(rawLimbs.forelimbType)
          ? rawLimbs.forelimbType
          : def.limbs.forelimbType,
      hindLegType:
        rawLimbs.hindLegType && validHindLeg.includes(rawLimbs.hindLegType)
          ? rawLimbs.hindLegType
          : def.limbs.hindLegType,
      nonSlipPadVisible:
        typeof rawLimbs.nonSlipPadVisible === 'boolean'
          ? rawLimbs.nonSlipPadVisible
          : def.limbs.nonSlipPadVisible,
      nonSlipPadTexture:
        rawLimbs.nonSlipPadTexture && validPadTex.includes(rawLimbs.nonSlipPadTexture)
          ? rawLimbs.nonSlipPadTexture
          : def.limbs.nonSlipPadTexture,
    },
  };
}

export function createInitialAffinity(): AffinityState {
  return { thermal: 0, mobility: 0, brood: 0 };
}

export function createInitialEvolutionState(): EvolutionState {
  return {
    thermalBranch: 0,
    mobilityBranch: 0,
    broodBranch: 0,
    activeForm: 'base',
    lineage: null,
    affinity: createInitialAffinity(),
    broodSpeed: 0,
    broodDps: 0,
    broodCap: 0,
    bodyGrowth: 0,
    thermalOverdrive: 0,
    glacierLeap: 0,
    spikedCarapace: 0,
    broodVariant: 0,
  };
}

export function getUpgradeDef(id: EvolutionUpgradeId): EvolutionUpgradeDef {
  return EVOLUTION_UPGRADES.find((u) => u.id === id) ?? EVOLUTION_UPGRADES[0];
}

export function getUpgradeCost(id: EvolutionUpgradeId, currentLevel: number): number | null {
  const def = getUpgradeDef(id);
  if (currentLevel >= def.maxLevel) return null;
  return def.baseCost + currentLevel * def.costStep;
}

export function getEvolvedFormName(form: EvolvedForm): string {
  switch (form) {
    case 'pyre_maw':
      return 'Pyre-Maw Ravager';
    case 'stalker_arachnid':
      return 'Stalker-Arachnid';
    case 'brood_matriarch':
      return 'Brood Matriarch';
    default:
      return 'Xenogorgon';
  }
}

/** Every upgrade belongs to the lineage of its category, so the branch you feed is the branch you grow. */
export function getUpgradeAffinityPath(id: EvolutionUpgradeId): AffinityPath {
  const category = getUpgradeDef(id).category;
  if (category === 'Thermal/Offense') return 'thermal';
  if (category === 'Mobility/Stealth') return 'mobility';
  return 'brood';
}

export function getEvolvedFormAffinityPath(form: EvolvedForm): AffinityPath | null {
  if (form === 'pyre_maw') return 'thermal';
  if (form === 'stalker_arachnid') return 'mobility';
  if (form === 'brood_matriarch') return 'brood';
  return null;
}

/** Affinity needed before the next level of this upgrade can be bought. */
export function getAffinityRequirement(id: EvolutionUpgradeId, currentLevel: number): number {
  const nextLevel = currentLevel + 1;
  return AFFINITY_REQUIREMENT_BY_LEVEL[nextLevel] ?? 0;
}

export function grantAffinity(state: EvolutionState, path: AffinityPath, amount: number): EvolutionState {
  if (!Number.isFinite(amount) || amount <= 0) return state;
  const current = state.affinity ?? createInitialAffinity();
  const next: AffinityState = { ...current, [path]: current[path] + amount };
  return { ...state, affinity: next };
}

export function getAffinityProgress(
  state: EvolutionState,
  path: AffinityPath
): { path: AffinityPath; value: number; requirement: number } {
  const affinity = state.affinity ?? createInitialAffinity();
  const value = affinity[path];
  const requirement = AFFINITY_REQUIREMENT_BY_LEVEL[3] ?? 0;
  return { path, value, requirement };
}

/**
 * A committed lineage closes the other two apexes: once one branch reached level 3 and
 * a form was taken, the other branch cores can still be improved but cannot reach their
 * own apex. That is the choice the run asks the player to make.
 */
/**
 * Commit the run to a lineage at the nymph choice. The first commitment wins: a later
 * attempt to switch is ignored, which is what "closed lineage" means to the player.
 */
export function commitLineage(state: EvolutionState, path: AffinityPath): EvolutionState {
  if (state.lineage && state.lineage !== path) return state;
  if (state.lineage === path) return state;
  return { ...state, lineage: path };
}

export function isLineageLocked(state: EvolutionState, id: EvolutionUpgradeId): boolean {  const lockedPath = state.lineage ?? getEvolvedFormAffinityPath(state.activeForm);
  if (!lockedPath) return false;
  const upgradePath = getUpgradeAffinityPath(id);
  if (upgradePath === lockedPath) return false;
  const def = getUpgradeDef(id);
  if (!def.isBranchCore) return false;
  return state[id] + 1 >= def.maxLevel;
}

export function getUpgradeBlockReason(
  state: EvolutionState,
  biomass: number,
  id: EvolutionUpgradeId
): UpgradeBlockReason | null {
  const currentLevel = state[id];
  const cost = getUpgradeCost(id, currentLevel);
  if (cost === null) return 'maxed';
  if (isLineageLocked(state, id)) return 'lineage';
  const affinity = state.affinity ?? createInitialAffinity();
  if (affinity[getUpgradeAffinityPath(id)] < getAffinityRequirement(id, currentLevel)) return 'affinity';
  if (biomass < cost) return 'biomass';
  return null;
}

export function canPurchaseUpgrade(state: EvolutionState, biomass: number, id: EvolutionUpgradeId): boolean {
  return getUpgradeBlockReason(state, biomass, id) === null;
}

export function purchaseUpgrade(
  state: EvolutionState,
  biomass: number,
  id: EvolutionUpgradeId
): UpgradePurchaseResult {
  const blockedReason = getUpgradeBlockReason(state, biomass, id);
  const currentLevel = state[id];
  const cost = getUpgradeCost(id, currentLevel);
  if (blockedReason !== null || cost === null) {
    return { nextState: state, nextBiomass: biomass, purchased: false, newlyUnlockedForm: null, blockedReason };
  }
  const nextLevel = currentLevel + 1;
  let nextActiveForm = state.activeForm;
  let newlyUnlockedForm: EvolvedForm | null = null;

  if (id === 'thermalBranch' && nextLevel === 3) {
    nextActiveForm = 'pyre_maw';
    newlyUnlockedForm = 'pyre_maw';
  } else if (id === 'mobilityBranch' && nextLevel === 3) {
    nextActiveForm = 'stalker_arachnid';
    newlyUnlockedForm = 'stalker_arachnid';
  } else if (id === 'broodBranch' && nextLevel === 3) {
    nextActiveForm = 'brood_matriarch';
    newlyUnlockedForm = 'brood_matriarch';
  }

  return {
    nextState: {
      ...state,
      [id]: nextLevel,
      activeForm: nextActiveForm,
    },
    nextBiomass: biomass - cost,
    purchased: true,
    newlyUnlockedForm,
    blockedReason: null,
  };
}

/** A form can be shown once its branch reached level 3, and only one lineage may be taken. */
export function canActivateForm(state: EvolutionState, form: EvolvedForm): boolean {
  if (form === 'base') return true;
  if (state.activeForm !== 'base' && state.activeForm !== form) return false;
  if (form === 'pyre_maw') return state.thermalBranch >= 3;
  if (form === 'stalker_arachnid') return state.mobilityBranch >= 3;
  if (form === 'brood_matriarch') return state.broodBranch >= 3;
  return false;
}

export function resolveEvolvedForm(state: EvolutionState): EvolvedForm {
  if (state.activeForm === 'pyre_maw' && state.thermalBranch >= 3) return 'pyre_maw';
  if (state.activeForm === 'stalker_arachnid' && state.mobilityBranch >= 3) return 'stalker_arachnid';
  if (state.activeForm === 'brood_matriarch' && state.broodBranch >= 3) return 'brood_matriarch';
  if (state.thermalBranch >= 3) return 'pyre_maw';
  if (state.mobilityBranch >= 3) return 'stalker_arachnid';
  if (state.broodBranch >= 3) return 'brood_matriarch';
  return 'base';
}

export function computeBroodStats(state: EvolutionState): ComputedBroodStats {
  const form = resolveEvolvedForm(state);
  const isBroodApex = form === 'brood_matriarch' || state.broodBranch >= 3;

  const followSpeed = 265 + state.broodSpeed * 35 + state.mobilityBranch * 15;
  const chaseSpeed = 325 + state.broodSpeed * 45 + state.mobilityBranch * 22;
  const baseDmg = 12 + state.broodDps * 4 + state.broodBranch * 2;
  const damage = Math.round(baseDmg * (isBroodApex ? 1.35 : 1));
  const droneDamage = Math.round((16 + state.broodDps * 5 + state.broodBranch * 4) * (isBroodApex ? 1.55 : 1));
  const attackCooldown = Math.max(0.32, 0.65 - state.broodDps * 0.07);
  const dps = Number((damage / attackCooldown).toFixed(1));
  const maxHp = 36 + state.broodDps * 9 + state.broodBranch * 8;
  const lifeSec = 45 + state.broodDps * 7 + state.broodBranch * 6;
  const maxBrood = MAX_BROOD_TOTAL + state.broodCap + state.broodBranch;
  const eggHatchTime = Math.max(1.5, EGG_HATCH_TIME - state.broodCap * 0.35 - state.broodBranch * 0.2);
  const hasSpitters = state.broodVariant > 0 || state.broodBranch >= 2;
  const doubleDroneEggs = isBroodApex;

  return {
    followSpeed,
    chaseSpeed,
    damage,
    droneDamage,
    attackCooldown,
    dps,
    maxHp,
    lifeSec,
    maxBrood,
    eggHatchTime,
    hasSpitters,
    doubleDroneEggs,
  };
}

export function computeMatriarchStats(
  state: EvolutionState,
  appearance: CharacterAppearance
): ComputedMatriarchStats {
  const evolvedForm = resolveEvolvedForm(state);
  const isPyre = evolvedForm === 'pyre_maw';
  const isStalker = evolvedForm === 'stalker_arachnid';
  const isMatriarch = evolvedForm === 'brood_matriarch';

  const growthScale = 1 + state.bodyGrowth * 0.08 + (isPyre ? 0.08 : isMatriarch ? 0.1 : 0);
  const scaleMultiplier = growthScale * appearance.bodyScale;
  const maxHpBonus = state.bodyGrowth * 15 + state.broodBranch * 20 + (isMatriarch ? 30 : 0);
  const slashDamageBonus = state.bodyGrowth * 6 + state.thermalBranch * 5 + (isPyre ? 14 : 0);
  const slashRangeBonus =
    state.bodyGrowth * 8 +
    Math.max(0, (appearance.bodyScale - 1) * 18) +
    (isPyre ? 16 : 0);

  const thermalRangeTotal =
    235 + state.thermalOverdrive * 40 + state.thermalBranch * 25 + (isPyre ? 75 : 0);
  const thermalConeMultiplier =
    1 + state.thermalOverdrive * 0.22 + state.thermalBranch * 0.12 + (isPyre ? 0.38 : 0);
  const thermalDamageMultiplier = 1 + state.thermalBranch * 0.18 + (isPyre ? 0.4 : 0);
  const puddleChance = state.thermalOverdrive * 0.35 + (state.thermalBranch >= 2 ? 0.3 : 0);

  const leapUnlocked = state.glacierLeap > 0 || state.mobilityBranch >= 2;
  const leapDamageMultiplier = isStalker ? 2.2 : 1 + state.glacierLeap * 0.25;
  const leapStunSec = 1.2 + state.glacierLeap * 0.4 + (isStalker ? 0.6 : 0);

  const reflectRatio =
    state.spikedCarapace * 0.35 + (state.broodBranch >= 2 ? 0.2 : 0) + (isMatriarch ? 0.25 : 0);

  const moveSpeedMultiplier =
    1 + state.mobilityBranch * 0.09 + (isStalker ? 0.12 : 0) - appearance.abdomenPosture * 0.06;
  const noiseMultiplier = isStalker ? 0 : Math.max(0.25, 1 - state.mobilityBranch * 0.25);
  const silentMovement = isStalker;
  const instantWoodDestruction = isPyre;
  const hasMonstrousWings = appearance.limbs.forelimbType === 'monstrous_wings';

  return {
    evolvedForm,
    scaleMultiplier,
    maxHpBonus,
    slashDamageBonus,
    slashRangeBonus,
    slashRangeTotal: Math.round(SLASH_RANGE + slashRangeBonus),
    radiusMultiplier: 1 + state.bodyGrowth * 0.06 + (isMatriarch ? 0.08 : 0),
    thermalRangeTotal,
    thermalConeMultiplier,
    thermalDamageMultiplier,
    puddleChance,
    leapUnlocked,
    leapDamageMultiplier,
    leapStunSec,
    reflectRatio,
    moveSpeedMultiplier,
    noiseMultiplier,
    silentMovement,
    instantWoodDestruction,
    hasMonstrousWings,
  };
}
