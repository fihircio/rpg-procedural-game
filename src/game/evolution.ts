import { EGG_HATCH_TIME, MAX_BROOD_TOTAL, SLASH_RANGE } from './rules';

export type CrestStyle = 'swept' | 'crown' | 'razor' | 'spire';
export type ClawStyle = 'triple' | 'scythe' | 'crusher';
export type EvolutionUpgradeId =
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
  shoulderPlates: boolean;
  wingFins: boolean;
  tailBarb: boolean;
  mandibles: boolean;
}

export interface CharacterAppearance {
  bodyScale: number;
  tailScale: number;
  crestStyle: CrestStyle;
  clawStyle: ClawStyle;
  carapaceColor: string;
  accentColor: string;
  glowColor: string;
  features: CharacterFeatures;
}

export interface EvolutionState {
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
  category: 'Brood' | 'Matriarch';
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
  attackCooldown: number;
  dps: number;
  maxHp: number;
  lifeSec: number;
  maxBrood: number;
  eggHatchTime: number;
  hasSpitters: boolean;
}

export interface ComputedMatriarchStats {
  scaleMultiplier: number;
  maxHpBonus: number;
  slashDamageBonus: number;
  slashRangeBonus: number;
  slashRangeTotal: number;
  radiusMultiplier: number;
  thermalRangeTotal: number;
  thermalConeMultiplier: number;
  puddleChance: number;
  leapUnlocked: boolean;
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
    id: 'broodSpeed',
    name: 'Brood Reflexes',
    category: 'Brood',
    description: 'Boosts hatchling dash and pursuit velocity across dense terrain.',
    maxLevel: 4,
    baseCost: 18,
    costStep: 12,
    formatStat: (lvl) => `${325 + lvl * 45} px/s Chase`,
  },
  {
    id: 'broodDps',
    name: 'Brood Venom Fangs',
    category: 'Brood',
    description: 'Increases hatchling bite damage, attack cadence, and brood vitality.',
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
    category: 'Brood',
    description: 'Expands maximum active brood allies and accelerates egg incubation.',
    maxLevel: 3,
    baseCost: 26,
    costStep: 18,
    formatStat: (lvl) => `${MAX_BROOD_TOTAL + lvl} Max Brood · ${(EGG_HATCH_TIME - lvl * 0.35).toFixed(1)}s`,
  },
  {
    id: 'bodyGrowth',
    name: 'Matriarch Titanism',
    category: 'Matriarch',
    description: 'Expands Matriarch body mass, claw reach, max vitality, and natural armor.',
    maxLevel: 4,
    baseCost: 22,
    costStep: 14,
    formatStat: (lvl) => `+${lvl * 8}% Body · +${lvl * 15} HP · +${lvl * 6} Claw`,
  },
  {
    id: 'thermalOverdrive',
    name: 'Thermal Overdrive',
    category: 'Matriarch',
    description: 'Expands fire/acid breath cone, extends reach, and leaves burning caustic scorch puddles.',
    maxLevel: 3,
    baseCost: 26,
    costStep: 16,
    formatStat: (lvl) => `+${lvl * 25}% Cone · +${lvl * 45}px Range · Caustic Puddles`,
  },
  {
    id: 'glacierLeap',
    name: 'Glacier Leap / Pounce',
    category: 'Matriarch',
    description: 'Unlocks a soaring bound (Q or Space) that leaps over obstacles and stuns foes with a frost shockwave.',
    maxLevel: 3,
    baseCost: 24,
    costStep: 16,
    formatStat: (lvl) => (lvl === 0 ? 'Locked' : `Bound Leap · ${(1.2 + lvl * 0.4).toFixed(1)}s Frost Stun`),
  },
  {
    id: 'spikedCarapace',
    name: 'Spiked Carapace',
    category: 'Matriarch',
    description: 'Fortifies dorsal exoskeleton to reflect melee damage directly back at attacking beasts.',
    maxLevel: 3,
    baseCost: 25,
    costStep: 16,
    formatStat: (lvl) => `${lvl * 35}% Melee Damage Reflected`,
  },
  {
    id: 'broodVariant',
    name: 'Brood Specialization',
    category: 'Brood',
    description: 'Mutates brood clutches to spawn Mini Acid Spitters alongside razor-claw Skirmishers.',
    maxLevel: 2,
    baseCost: 30,
    costStep: 20,
    formatStat: (lvl) => (lvl === 0 ? 'Skirmishers Only' : 'Mini Acid Spitters Unlocked'),
  },
];

export function createDefaultAppearance(): CharacterAppearance {
  return {
    bodyScale: 1.0,
    tailScale: 1.0,
    crestStyle: 'swept',
    clawStyle: 'triple',
    carapaceColor: '#1b353e',
    accentColor: '#67e8f9',
    glowColor: '#22d3ee',
    features: {
      dorsalSpines: true,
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
    bodyScale: typeof obj.bodyScale === 'number' && Number.isFinite(obj.bodyScale)
      ? clampRange(obj.bodyScale, 0.85, 1.45)
      : def.bodyScale,
    tailScale: typeof obj.tailScale === 'number' && Number.isFinite(obj.tailScale)
      ? clampRange(obj.tailScale, 0.8, 1.5)
      : def.tailScale,
    crestStyle: obj.crestStyle && validCrest.includes(obj.crestStyle) ? obj.crestStyle : def.crestStyle,
    clawStyle: obj.clawStyle && validClaw.includes(obj.clawStyle) ? obj.clawStyle : def.clawStyle,
    carapaceColor: typeof obj.carapaceColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.carapaceColor)
      ? obj.carapaceColor
      : def.carapaceColor,
    accentColor: typeof obj.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.accentColor)
      ? obj.accentColor
      : def.accentColor,
    glowColor: typeof obj.glowColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.glowColor)
      ? obj.glowColor
      : def.glowColor,
    features: {
      dorsalSpines: typeof obj.features?.dorsalSpines === 'boolean' ? obj.features.dorsalSpines : def.features.dorsalSpines,
      shoulderPlates: typeof obj.features?.shoulderPlates === 'boolean' ? obj.features.shoulderPlates : def.features.shoulderPlates,
      wingFins: typeof obj.features?.wingFins === 'boolean' ? obj.features.wingFins : def.features.wingFins,
      tailBarb: typeof obj.features?.tailBarb === 'boolean' ? obj.features.tailBarb : def.features.tailBarb,
      mandibles: typeof obj.features?.mandibles === 'boolean' ? obj.features.mandibles : def.features.mandibles,
    },
  };
}

export function createInitialEvolutionState(): EvolutionState {
  return {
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

export function canPurchaseUpgrade(
  state: EvolutionState,
  biomass: number,
  id: EvolutionUpgradeId
): boolean {
  const cost = getUpgradeCost(id, state[id]);
  return cost !== null && biomass >= cost;
}

export function purchaseUpgrade(
  state: EvolutionState,
  biomass: number,
  id: EvolutionUpgradeId
): { nextState: EvolutionState; nextBiomass: number; purchased: boolean } {
  const cost = getUpgradeCost(id, state[id]);
  if (cost === null || biomass < cost) {
    return { nextState: state, nextBiomass: biomass, purchased: false };
  }
  return {
    nextState: {
      ...state,
      [id]: state[id] + 1,
    },
    nextBiomass: biomass - cost,
    purchased: true,
  };
}

export function computeBroodStats(state: EvolutionState): ComputedBroodStats {
  const followSpeed = 265 + state.broodSpeed * 35;
  const chaseSpeed = 325 + state.broodSpeed * 45;
  const damage = 12 + state.broodDps * 4;
  const attackCooldown = Math.max(0.35, 0.65 - state.broodDps * 0.07);
  const dps = Number((damage / attackCooldown).toFixed(1));
  const maxHp = 36 + state.broodDps * 9;
  const lifeSec = 45 + state.broodDps * 7;
  const maxBrood = MAX_BROOD_TOTAL + state.broodCap;
  const eggHatchTime = Math.max(1.8, EGG_HATCH_TIME - state.broodCap * 0.35);
  const hasSpitters = state.broodVariant > 0;

  return {
    followSpeed,
    chaseSpeed,
    damage,
    attackCooldown,
    dps,
    maxHp,
    lifeSec,
    maxBrood,
    eggHatchTime,
    hasSpitters,
  };
}

export function computeMatriarchStats(
  state: EvolutionState,
  appearance: CharacterAppearance
): ComputedMatriarchStats {
  const growthScale = 1 + state.bodyGrowth * 0.08;
  const scaleMultiplier = growthScale * appearance.bodyScale;
  const maxHpBonus = state.bodyGrowth * 15;
  const slashDamageBonus = state.bodyGrowth * 6;
  const slashRangeBonus = state.bodyGrowth * 8 + Math.max(0, (appearance.bodyScale - 1) * 18);
  const thermalRangeTotal = 235 + state.thermalOverdrive * 45;
  const thermalConeMultiplier = 1 + state.thermalOverdrive * 0.25;
  const puddleChance = state.thermalOverdrive * 0.35;
  const leapUnlocked = state.glacierLeap > 0;
  const leapStunSec = 1.2 + state.glacierLeap * 0.4;
  const reflectRatio = state.spikedCarapace * 0.35;

  return {
    scaleMultiplier,
    maxHpBonus,
    slashDamageBonus,
    slashRangeBonus,
    slashRangeTotal: Math.round(SLASH_RANGE + slashRangeBonus),
    radiusMultiplier: 1 + state.bodyGrowth * 0.06,
    thermalRangeTotal,
    thermalConeMultiplier,
    puddleChance,
    leapUnlocked,
    leapStunSec,
    reflectRatio,
  };
}
