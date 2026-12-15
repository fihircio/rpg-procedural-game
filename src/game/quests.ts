/**
 * Run quests: three short chains (exploration, hunt, evolution) that turn a run
 * into a list of reachable goals. Each completed quest pays biomass, which is the
 * same currency the evolution upgrades cost — so playing the game is what funds
 * growing the matriarch.
 *
 * Pure data + pure functions: no game state, no rendering, no storage. The engine
 * owns the log and calls advanceQuests() from the events that move it.
 */

export type QuestCategory = 'exploration' | 'hunt' | 'evolution';

export type QuestMetric =
  | 'biomesDiscovered'
  | 'cavernVisited'
  | 'skyVisited'
  | 'kills'
  | 'eliteKills'
  | 'bossKills'
  | 'hatchlingsHatched'
  | 'upgradesPurchased'
  | 'apexReached';

export interface QuestDef {
  id: string;
  category: QuestCategory;
  title: string;
  description: string;
  metric: QuestMetric;
  target: number;
  rewardBiomass: number;
}

export interface QuestState {
  id: string;
  progress: number;
  completed: boolean;
}

export type QuestLog = Record<string, QuestState>;

export interface QuestView {
  id: string;
  category: QuestCategory;
  title: string;
  description: string;
  progress: number;
  target: number;
  rewardBiomass: number;
  completed: boolean;
}

export interface QuestAdvanceResult {
  log: QuestLog;
  completed: QuestDef[];
  rewardBiomass: number;
}

export const QUEST_CATEGORIES: QuestCategory[] = ['exploration', 'hunt', 'evolution'];

export const QUEST_CATEGORY_LABELS: Record<QuestCategory, string> = {
  exploration: 'Exploration',
  hunt: 'Hunt',
  evolution: 'Evolution',
};

/**
 * Twelve quests in three chains. A chain only moves one quest at a time: the next
 * quest starts counting once the one before it is done, and targets are the extra
 * work that quest asks for (so "3 more biomes" really is three more).
 */
export const QUEST_DEFS: QuestDef[] = [
  {
    id: 'explore-three-biomes',
    category: 'exploration',
    title: 'First Steps',
    description: 'Discover 3 biomes.',
    metric: 'biomesDiscovered',
    target: 3,
    rewardBiomass: 25,
  },
  {
    id: 'explore-six-biomes',
    category: 'exploration',
    title: 'Wide Wanderer',
    description: 'Discover 3 more biomes.',
    metric: 'biomesDiscovered',
    target: 3,
    rewardBiomass: 45,
  },
  {
    id: 'explore-cavern',
    category: 'exploration',
    title: 'Into the Dark',
    description: 'Descend into the caverns through a sinkhole.',
    metric: 'cavernVisited',
    target: 1,
    rewardBiomass: 35,
  },
  {
    id: 'explore-sky',
    category: 'exploration',
    title: 'Above the Canopy',
    description: 'Climb to the high canopy or the sky ledges.',
    metric: 'skyVisited',
    target: 1,
    rewardBiomass: 50,
  },
  {
    id: 'hunt-five-kills',
    category: 'hunt',
    title: 'First Blood',
    description: 'Slay 5 creatures.',
    metric: 'kills',
    target: 5,
    rewardBiomass: 25,
  },
  {
    id: 'hunt-ten-more-kills',
    category: 'hunt',
    title: 'Seasoned Hunter',
    description: 'Slay 10 more creatures.',
    metric: 'kills',
    target: 10,
    rewardBiomass: 45,
  },
  {
    id: 'hunt-elites',
    category: 'hunt',
    title: 'Trophy Hunter',
    description: 'Slay 3 elite creatures — brutes, hunters, crystal beetles or crag raptors.',
    metric: 'eliteKills',
    target: 3,
    rewardBiomass: 60,
  },
  {
    id: 'hunt-apex-boss',
    category: 'hunt',
    title: 'Dreadgorgon Slain',
    description: 'Slay the Apex Dreadgorgon.',
    metric: 'bossKills',
    target: 1,
    rewardBiomass: 150,
  },
  {
    id: 'evo-two-upgrades',
    category: 'evolution',
    title: 'First Mutation',
    description: 'Buy 2 evolution upgrades.',
    metric: 'upgradesPurchased',
    target: 2,
    rewardBiomass: 30,
  },
  {
    id: 'evo-hatch-three',
    category: 'evolution',
    title: 'Brood Mother',
    description: 'Hatch 3 brood allies.',
    metric: 'hatchlingsHatched',
    target: 3,
    rewardBiomass: 40,
  },
  {
    id: 'evo-three-more-upgrades',
    category: 'evolution',
    title: 'Deep Mutation',
    description: 'Buy 3 more evolution upgrades.',
    metric: 'upgradesPurchased',
    target: 3,
    rewardBiomass: 60,
  },
  {
    id: 'evo-apex-form',
    category: 'evolution',
    title: 'Ascension',
    description: 'Reach an apex form — Pyre-Maw, Stalker-Arachnid or Brood Matriarch.',
    metric: 'apexReached',
    target: 1,
    rewardBiomass: 120,
  },
];

export const QUEST_TOTAL = QUEST_DEFS.length;

export const QUEST_TOTAL_REWARD = QUEST_DEFS.reduce((sum, q) => sum + q.rewardBiomass, 0);

export function createQuestLog(): QuestLog {
  const log: QuestLog = {};
  for (const def of QUEST_DEFS) {
    log[def.id] = { id: def.id, progress: 0, completed: false };
  }
  return log;
}

export function chainQuests(category: QuestCategory): QuestDef[] {
  return QUEST_DEFS.filter((q) => q.category === category);
}

/** The quest in this chain that is currently counting. */
export function activeQuestFor(log: QuestLog, category: QuestCategory): QuestDef | null {
  for (const def of chainQuests(category)) {
    const state = log[def.id];
    if (!state || !state.completed) return def;
  }
  return null;
}

export function questView(log: QuestLog, def: QuestDef): QuestView {
  const state = log[def.id];
  return {
    id: def.id,
    category: def.category,
    title: def.title,
    description: def.description,
    progress: state ? state.progress : 0,
    target: def.target,
    rewardBiomass: def.rewardBiomass,
    completed: state ? state.completed : false,
  };
}

/** One card per chain for the HUD: the active quest, or the finished chain's last quest. */
export function questChainViews(log: QuestLog): QuestView[] {
  const views: QuestView[] = [];
  for (const category of QUEST_CATEGORIES) {
    const chain = chainQuests(category);
    const active = activeQuestFor(log, category);
    const def = active ?? chain[chain.length - 1];
    if (def) views.push(questView(log, def));
  }
  return views;
}

export function questCompletion(log: QuestLog): { completed: number; total: number } {
  let completed = 0;
  for (const def of QUEST_DEFS) {
    if (log[def.id]?.completed) completed += 1;
  }
  return { completed, total: QUEST_DEFS.length };
}

export function allQuestsComplete(log: QuestLog): boolean {
  const { completed, total } = questCompletion(log);
  return completed >= total;
}

/**
 * Feed one game event into the log. Only the first unfinished quest of a chain can
 * move, so a chain never retroactively completes several steps from one event.
 */
export function advanceQuests(log: QuestLog, metric: QuestMetric, amount = 1): QuestAdvanceResult {
  if (!Number.isFinite(amount) || amount <= 0) {
    return { log, completed: [], rewardBiomass: 0 };
  }

  let next = log;
  const completedDefs: QuestDef[] = [];
  let rewardBiomass = 0;

  for (const category of QUEST_CATEGORIES) {
    const def = activeQuestFor(log, category);
    if (!def || def.metric !== metric) continue;
    const state = log[def.id] ?? { id: def.id, progress: 0, completed: false };
    const progress = Math.min(def.target, state.progress + amount);
    const completed = progress >= def.target;

    if (next === log) next = { ...log };
    next[def.id] = { id: def.id, progress, completed };

    if (completed) {
      completedDefs.push(def);
      rewardBiomass += def.rewardBiomass;
    }
  }

  return { log: next, completed: completedDefs, rewardBiomass };
}
