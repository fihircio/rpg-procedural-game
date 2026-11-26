import { EnemyKind } from './types';

export interface BestiaryEntry {
  kind: EnemyKind;
  name: string;
  classification: string;
  habitat: string;
  threatTier: string;
  lore: string;
  weakness: string;
  tactics: string;
  accentColor: string;
}

export interface BestiaryProgress {
  discovered: boolean;
  kills: number;
  firstSeenAt: number | null;
}

export type BestiaryMap = Record<EnemyKind, BestiaryProgress>;

export const BESTIARY_ENTRIES: BestiaryEntry[] = [
  {
    kind: 'stalker',
    name: 'Canopy Stalker',
    classification: 'Pack Flanker',
    habitat: 'Emerald Canopy · Sunlit Fernglade',
    threatTier: 'Moderate',
    lore: 'Lean, ridge-spined pack hunters that prowl beneath fern fronds. They circle larger prey at a measured trot, communicating via low chirrs before committing to a synchronized pounce.',
    weakness: 'Vulnerable to wide Claw Slash arcs mid-orbit and thermal scorch trails.',
    tactics: 'Watch for the dashed amber sight-line telegraph and side-step perpendicular to its lunge, then counter-slash during its recovery beat.',
    accentColor: '#f59e0b',
  },
  {
    kind: 'brute',
    name: 'Ironclad Brute',
    classification: 'Armored Juggernaut',
    habitat: 'Overgrown Ruins · Thermal Caldera',
    threatTier: 'High',
    lore: 'Heavy-plated wardens clad in scavenged expedition alloy and fused basalt plates. Their colossal mauls shatter ancient stonework, yet their joints overheat rapidly under sustained fire.',
    weakness: 'Thermal Breath melts away 45% heavy armor plating and inflicts continuous burn damage.',
    tactics: 'Sweep Thermal Breath across its shield before closing in for claw slashes. Step outside the crimson ground-slam ring during its 0.65s windup.',
    accentColor: '#94a3b8',
  },
  {
    kind: 'spitter',
    name: 'Spore Weaver',
    classification: 'Ranged Acid Kiter',
    habitat: 'Sunlit Fernglade · Overgrown Ruins',
    threatTier: 'Elevated',
    lore: 'Swollen bioluminescent beasts whose dorsal sacs ferment pressurized mycotoxins. They instinctively maintain distance, retreating behind trees whenever a predator closes in.',
    weakness: 'Low vitality and fragile carapace; easily overwhelmed by darting Brood Hatchlings.',
    tactics: 'Hatchling allies chase down retreating Spitters effortlessly. Sidestep their lime aim-line telegraph and avoid the lingering acid puddle on impact.',
    accentColor: '#a3e635',
  },
  {
    kind: 'vine',
    name: 'Snapthorn Vine',
    classification: 'Ambush Flora',
    habitat: 'Deep Thickets · Emerald Canopy',
    threatTier: 'Moderate',
    lore: 'Carnivorous root-clusters anchored to rich jungle soil. Dormant until vibrations disturb nearby moss, their crimson buds swell and launch razor-barbed seed spines in a tight fan.',
    weakness: 'Rooted in place; burns rapidly under Thermal Breath or sustained melee slashes.',
    tactics: 'When a crimson pulse ring forms around the cluster, strafe out of its firing lane or burst it down before the radial thorn volley fires.',
    accentColor: '#f43f5e',
  },
  {
    kind: 'hunter',
    name: 'Expedition Tracker',
    classification: 'Armed Recon Squad',
    habitat: 'High Threat Sectors · Scent Trails',
    threatTier: 'Severe',
    lore: 'Armored expedition reconnaissance operatives dispatched once high alert or scorched trails are detected. They track prey using wide amber searchlights and fire long-range tranquilizer darts and capture nets.',
    weakness: 'Vulnerable to Glacier Leap pounces and flanking brood swarms outside their searchlight cone.',
    tactics: 'Do not linger inside the searchlight beam. Flank swiftly or leap over obstacles to crush their defensive line before nets are deployed.',
    accentColor: '#38bdf8',
  },
  {
    kind: 'boss',
    name: 'Apex Dreadgorgon',
    classification: 'Colossal Rival Apex',
    habitat: 'Ancient Landmark Ruins · Glacial Basins',
    threatTier: 'CATASTROPHIC',
    lore: 'A prime titan of an ancient prehistoric strain. Protected by impenetrable basalt carapace plates, it commands seismic shockwave stomps and volatile bio-mortar shell bombardments.',
    weakness: 'Dorsal heat vents melt under concentrated Thermal Breath. Defeating it yields an Apex Mutation Core (+75 Biomass).',
    tactics: 'Evade its red mortar target rings and ground shockwave stamps. Pounce with Glacier Leap during recovery beats and summon your full brood clutch to draw fire.',
    accentColor: '#ec4899',
  },
];

export function createInitialBestiaryProgress(): BestiaryMap {
  return {
    stalker: { discovered: false, kills: 0, firstSeenAt: null },
    brute: { discovered: false, kills: 0, firstSeenAt: null },
    spitter: { discovered: false, kills: 0, firstSeenAt: null },
    vine: { discovered: false, kills: 0, firstSeenAt: null },
    hunter: { discovered: false, kills: 0, firstSeenAt: null },
    boss: { discovered: false, kills: 0, firstSeenAt: null },
  };
}

export function recordFaunaEncounter(
  progress: BestiaryMap,
  kind: EnemyKind,
  elapsedSec: number
): { nextProgress: BestiaryMap; newlyUnlocked: boolean } {
  const current = progress[kind];
  if (current.discovered) {
    return { nextProgress: progress, newlyUnlocked: false };
  }
  return {
    newlyUnlocked: true,
    nextProgress: {
      ...progress,
      [kind]: {
        ...current,
        discovered: true,
        firstSeenAt: Math.round(elapsedSec),
      },
    },
  };
}

export function recordFaunaKill(
  progress: BestiaryMap,
  kind: EnemyKind,
  elapsedSec: number
): BestiaryMap {
  const current = progress[kind];
  return {
    ...progress,
    [kind]: {
      discovered: true,
      kills: current.kills + 1,
      firstSeenAt: current.firstSeenAt ?? Math.round(elapsedSec),
    },
  };
}

export function countDiscoveredFauna(progress: BestiaryMap): number {
  let count = 0;
  for (const entry of BESTIARY_ENTRIES) {
    if (progress[entry.kind]?.discovered) count++;
  }
  return count;
}

export function getBestiaryEntry(kind: EnemyKind): BestiaryEntry {
  return BESTIARY_ENTRIES.find((e) => e.kind === kind) ?? BESTIARY_ENTRIES[0];
}
