import { EGG_HATCH_TIME, MAX_BROOD_TOTAL, SLASH_RANGE } from './rules';
import type { EvolvedForm } from './types';

export type CrestStyle = 'swept' | 'crown' | 'razor' | 'spire';
export type ClawStyle = 'triple' | 'scythe' | 'crusher';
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
}

export interface EvolutionState {
  thermalBranch: number;
  mobilityBranch: number;
  broodBranch: number;
  activeForm: EvolvedForm;
  broodSpeed: number;
  broodDps: number;
  broodCap: number;
  bodyGrowth: number;
  thermalOverdrive: number;
  glacierLeap: number;
  spikedCarapace: number;
  broodVariant: number;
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
  };
}

function clampRange(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function sanitizeAppearance(raw: unknown): CharacterAppearance {
  const def = createDefaultAppearance();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Partial<CharacterAppearance>;

  const validCrest: CrestStyle[] = ['swept', 'crown', 'razor', 'spire'];
  const validClaw: ClawStyle[] = ['triple', 'scythe', 'crusher'];

  return {
    bodyScale:
      typeof obj.bodyScale === 'number' && Number.isFinite(obj.bodyScale)
        ? clampRange(obj.bodyScale, 0.85, 1.45)
        : def.bodyScale,
    tailScale:
      typeof obj.tailScale === 'number' && Number.isFinite(obj.tailScale)
        ? clampRange(obj.tailScale, 0.8, 1.5)
        : def.tailScale,
    torsoLength:
      typeof obj.torsoLength === 'number' && Number.isFinite(obj.torsoLength)
        ? clampRange(obj.torsoLength, 0.75, 1.55)
        : def.torsoLength,
    abdomenPosture:
      typeof obj.abdomenPosture === 'number' && Number.isFinite(obj.abdomenPosture)
        ? clampRange(obj.abdomenPosture, -0.35, 0.35)
        : def.abdomenPosture,
    crestStyle: obj.crestStyle && validCrest.includes(obj.crestStyle) ? obj.crestStyle : def.crestStyle,
    clawStyle: obj.clawStyle && validClaw.includes(obj.clawStyle) ? obj.clawStyle : def.clawStyle,
    carapaceColor:
      typeof obj.carapaceColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.carapaceColor)
        ? obj.carapaceColor
        : def.carapaceColor,
    accentColor:
      typeof obj.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.accentColor)
        ? obj.accentColor
        : def.accentColor,
    glowColor:
      typeof obj.glowColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.glowColor)
        ? obj.glowColor
        : def.glowColor,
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
  };
}

export function createInitialEvolutionState(): EvolutionState {
  return {
    thermalBranch: 0,
    mobilityBranch: 0,
    broodBranch: 0,
    activeForm: 'base',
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

export function resolveEvolvedForm(state: EvolutionState): EvolvedForm {
  if (state.activeForm === 'pyre_maw' && state.thermalBranch >= 3) return 'pyre_maw';
  if (state.activeForm === 'stalker_arachnid' && state.mobilityBranch >= 3) return 'stalker_arachnid';
  if (state.activeForm === 'brood_matriarch' && state.broodBranch >= 3) return 'brood_matriarch';
  if (state.thermalBranch >= 3) return 'pyre_maw';
  if (state.mobilityBranch >= 3) return 'stalker_arachnid';
  if (state.broodBranch >= 3) return 'brood_matriarch';
  return 'base';
}

export function canPurchaseUpgrade(
  state: EvolutionState,
  biomass: number,
  id: EvolutionUpgradeId
): boolean {
  const level = state[id];
  const cost = getUpgradeCost(id, level);
  return cost !== null && biomass >= cost;
}

export function purchaseUpgrade(
  state: EvolutionState,
  biomass: number,
  id: EvolutionUpgradeId
): { nextState: EvolutionState; nextBiomass: number; purchased: boolean; newlyUnlockedForm: EvolvedForm | null } {
  const currentLevel = state[id];
  const cost = getUpgradeCost(id, currentLevel);
  if (cost === null || biomass < cost) {
    return { nextState: state, nextBiomass: biomass, purchased: false, newlyUnlockedForm: null };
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
  };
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
  };
}
