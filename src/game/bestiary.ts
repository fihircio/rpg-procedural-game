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
    classification: 'Site-501 Recovery Squad',
    habitat: 'Site-501 Ruins · High Threat Sectors',
    threatTier: 'Severe',
    lore: 'Armored Site-501 recovery operatives sent out when high alert or scorched trails are detected — the lab’s answer to whatever got out. They track prey with wide amber searchlights and fire long-range tranquilizer darts and capture nets.',
    weakness: 'Vulnerable to Glacier Leap pounces and flanking brood swarms outside their searchlight cone.',
    tactics: 'Do not linger inside the searchlight beam. Flank swiftly or leap over obstacles to crush their defensive line before nets are deployed.',
    accentColor: '#38bdf8',
  },
  {
    kind: 'boss',
    name: 'Apex Dreadgorgon',
    classification: 'The Prime — Colossal Apex',
    habitat: 'Site-501 Ruins · Glacial Basins',
    threatTier: 'CATASTROPHIC',
    lore: 'What came out of Tube 3. The lab calls her the Apex Dreadgorgon; the logs call her the Prime — a prime titan of an ancient prehistoric strain, older than the dodo she was supposed to become. She is the mother of the clutch in the clearing, and she is still looking for her last egg.',
    weakness: 'Dorsal heat vents melt under concentrated Thermal Breath. Defeating it yields an Apex Mutation Core (+75 Biomass).',
    tactics: 'Read her three tongues: an 🔥 ember slam rings the ground under you, a 🌀 brood fan looses eight violet mortars, and a 🌪 wind dash crosses the arena in a teal blur — sidestep it and punish the recovery. Pounce with Glacier Leap during those beats and let the brood draw fire.',
    accentColor: '#ec4899',
  },
  {
    kind: 'ultra',
    name: 'Gigantic Ultra',
    classification: 'The Ultra — Colossal Apex',
    habitat: 'Anywhere the hunt has run too long',
    threatTier: 'ULTRA',
    lore: "The Prime was the trial's first child; the Ultra is what the reaction becomes when it is allowed to grow. An obsidian-plated colossus crowned with a forest of horns, her chest split by magenta heat, she wakes only once the hunt has dragged on — or once her elder sister is put down. Her vitality is exactly three times the matriarch's at the moment she rises.",
    weakness: 'Her wind-ups are long and her dash is a straight line. Bait the ember slam onto open ground, sidestep the wind dash, and spend the recovery on Thermal Breath and Glacier Leap. Defeating her yields two Apex Cores and an Ultra bounty (+1500 score, +120 Biomass).',
    tactics: 'The Prime\'s three tongues, grown enormous: an ember slam with a much wider ring, a fan of twelve brood mortars, and a longer, faster wind dash. Never trade hits — she hits harder than the Prime and starts with three times your vitality. She wakes 12 s after the Prime is slain — or on a late timer (about 2 min 40 s) once no other boss is standing — and never respawns.',
    accentColor: '#f43f5e',
  },
  {
    kind: 'cave_stalker',
    name: 'Blind Cave Stalker',
    classification: 'Acoustic Ambush Hunter',
    habitat: 'Subterranean Cavern Chambers',
    threatTier: 'High',
    lore: 'Eyeless, translucent-carapaced predators evolved inside lightless sinkhole networks. Twin cranial tympanic pits lock onto footsteps, sprints, and thermal hiss within local chambers.',
    weakness: 'Relies on sound and heat ripples; Echolocation Roar (R) reveals it early, and Acid Spit strips its thin dorsal membrane.',
    tactics: 'Approach calmly or stun it with Glacier Leap. Once alerted by heavy footsteps or thermal jets, it lunges blindly along your acoustic trail.',
    accentColor: '#22d3ee',
  },
  {
    kind: 'crystal_beetle',
    name: 'Armored Crystal Beetle',
    classification: 'Mineral Carapace Grazer',
    habitat: 'Subterranean Cavern · Thermal Abyss',
    threatTier: 'Elevated',
    lore: 'Lumbering hexapods whose backs grow living amethyst quartz spires from cavern mineral seams. Territorial within their home chamber, they deflect careless claw blows until their crystal plating cracks.',
    weakness: 'Sustained Thermal Breath and Acid Spit melt its mineral carapace, shattering crystals into high-yield Biomass & Wood shards.',
    tactics: 'Shatter its 55% armor plating with Thermal Breath or corrosive Acid Spit before finishing it with claws for rich Crystal Shards.',
    accentColor: '#a855f7',
  },
  {
    kind: 'sky_skimmer',
    name: 'Canopy Sky-Skimmer',
    classification: 'Aerial Glider Predator',
    habitat: 'High Canopy · Sky Ledges',
    threatTier: 'High',
    lore: 'Sleek membrane-winged predators that ride thermal updrafts between towering canopy plateaus. They circle elevated ledges and execute razor-wing diving passes against intruders, disengaging if prey drops into the lower jungle.',
    weakness: 'Fragile flight membranes; Roar Call summons Adult Drones skyward to intercept them mid-air, and Acid Spit grounds their glide.',
    tactics: 'Sidestep or leap over their diving strafe run, summon flying Adult Drones with [R], and strike while they bank cleanly into a turn.',
    accentColor: '#38bdf8',
  },
  {
    kind: 'crag_raptor',
    name: 'Tempest Crag-Raptor',
    classification: 'High-Altitude Apex Avian',
    habitat: 'Sky Ledges · Cliff Overhangs',
    threatTier: 'Severe',
    lore: 'Slate-armored avian hunters nesting atop wind-scoured floating rock outcrops. They beat storm-charged wings to hurl slicing wind-darts across exposed sky bridges before swooping in with hooked talons.',
    weakness: 'Sheltered stone overhangs block their airborne darts; Thermal Breath singes their pinions and strips light cliff armor.',
    tactics: 'Use rocky overhangs for cover against wind-darts during gusts, then counter-strike with Claw Slash or Glacier Leap when it dives onto the plateau.',
    accentColor: '#fde047',
  },
  {
    kind: 'dodo',
    name: 'Revenant Dodo',
    classification: "Project DODO's Only Success",
    habitat: 'Site-501 Ruins · Perimeter Post',
    threatTier: 'None',
    lore: 'Round, plump and utterly unimpressed: the one thing the lab actually brought back. It has no idea it is a miracle. It knows where the berries are, and it would like to get back to them.',
    weakness: 'Nothing to defend with; it only runs, and it runs badly.',
    tactics: 'It waddles off in a panic the moment you come near. It is the whole reason Site-501 exists — do with it what a matriarch does.',
    accentColor: '#fbbf24',
  },
  {
    kind: 'researcher',
    name: 'Site Researcher',
    classification: 'Surviving Lab Staff',
    habitat: 'Site-501 Ruins · Perimeter Post',
    threatTier: 'Harmless',
    lore: 'A professor who was out of the chamber at 03:12 — or one who came back to look. The lab coat is still white; the hands are not steady. They hide by the terminals, whispering readings into a dead recorder — and their voices carry through the ruins long before you find them. They will not raise a hand against you.',
    weakness: 'Nothing to defend with. They cower when cornered and tire quickly.',
    tactics: 'Follow the muttering — the three survivors each have their own voice. They freeze and shield their head once you are close, then bolt the moment you back off. Corner one for a little biomass — and the last lab gossip they have left.',
    accentColor: '#e2e8f0',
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
    ultra: { discovered: false, kills: 0, firstSeenAt: null },
    cave_stalker: { discovered: false, kills: 0, firstSeenAt: null },
    crystal_beetle: { discovered: false, kills: 0, firstSeenAt: null },
    sky_skimmer: { discovered: false, kills: 0, firstSeenAt: null },
    crag_raptor: { discovered: false, kills: 0, firstSeenAt: null },
    dodo: { discovered: false, kills: 0, firstSeenAt: null },
    researcher: { discovered: false, kills: 0, firstSeenAt: null },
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
