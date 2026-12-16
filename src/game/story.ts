/**
 * The backstory of Xenogorgon: Site-501, Project DODO, the specimen that should
 * have been a dodo, and the three-tongued thing that came out of the tank.
 *
 * Pure text data plus small pure helpers. The prologue shows PROLOGUE_PANELS;
 * ARCHIVE_ENTRIES are the lab logs read from terminals in the world.
 */

export interface ProloguePanel {
  id: string;
  /** Small uppercase line above the title, like a scene slate. */
  kicker: string;
  title: string;
  lines: string[];
  /** Which illustration motif the prologue screen draws for this panel. */
  art: 'site' | 'dodo' | 'trial' | 'tongues' | 'breach' | 'clutch';
  /** 'pre' panels lead into the playable breakout; 'post' panels follow it. */
  phase: 'pre' | 'post';
}

export const PROLOGUE_PANELS: ProloguePanel[] = [
  {
    id: 'site',
    kicker: 'SITE-501 · DEEP JUNGLE',
    title: 'Project DODO',
    lines: [
      'They came to bring back a bird that went extinct before history began.',
      'All they needed was one clean sample: SCP-50109802 — recovered from the glacier, older than the ice itself.',
    ],
    art: 'site',
    phase: 'pre',
  },
  {
    id: 'dodo',
    kicker: 'TRIAL 14 · 03:12',
    title: 'The sample did not become a dodo.',
    lines: [
      'The tank clouded. The room went quiet.',
      'In the projection ring, the dodo they were promised never appeared.',
    ],
    art: 'dodo',
    phase: 'pre',
  },
  {
    id: 'reaction',
    kicker: 'THE REACTION',
    title: 'The glass bulged from the inside.',
    lines: [
      'Once. Twice. The lights in the room went amber.',
      'Something in the sample was not going to wait for the protocol.',
    ],
    art: 'trial',
    phase: 'pre',
  },
  {
    id: 'tongues',
    kicker: 'THE REACTION',
    title: 'Three tongues came out of the dark.',
    lines: [
      'One that burned. One that moved like wind. One that made more.',
      'It was not the dodo. It was older than the dodo. It was the mother.',
    ],
    art: 'tongues',
    phase: 'post',
  },
  {
    id: 'breach',
    kicker: 'CONTAINMENT FAILED',
    title: 'It broke the tube.',
    lines: [
      'It ate every professor in the room — then it went out through the research station and into the trees.',
    ],
    art: 'breach',
    phase: 'post',
  },
  {
    id: 'clutch',
    kicker: 'TWO DAYS LATER',
    title: 'A clutch in the clearing.',
    lines: [
      'At the edge of the ruins, under the ferns, something warm began to move.',
      'You are the last egg she left behind.',
    ],
    art: 'clutch',
    phase: 'post',
  },
  {
    id: 'begin',
    kicker: 'GLACIAL MATRIARCH',
    title: 'Survive. Grow. Brood.',
    lines: [
      'The jungle is yours to take. Find Site-501 in the ruins.',
      'Read what they wrote. And when the Apex Dreadgorgon comes — remember where you came from.',
    ],
    art: 'clutch',
    phase: 'post',
  },
];

/** The cards shown before the playable breakout, and the ones shown after it. */
export const PROLOGUE_PRE_PANELS: ProloguePanel[] = PROLOGUE_PANELS.filter((p) => p.phase === 'pre');
export const PROLOGUE_POST_PANELS: ProloguePanel[] = PROLOGUE_PANELS.filter((p) => p.phase === 'post');

export interface ArchiveEntry {
  id: string;
  order: number;
  title: string;
  /** The terminal or note the entry is read from. */
  source: string;
  body: string[];
}

export const ARCHIVE_ENTRIES: ArchiveEntry[] = [
  {
    id: 'clutch',
    order: 1,
    title: 'Field Note — The Clearing',
    source: 'SITE-501 · FIELD TERMINAL',
    body: [
      'We tracked her for two days before the trail went cold at a clearing south-east of the ruins.',
      'The nest is empty. There were eggs in it. One is left — warm, alive, and it does not want to be found.',
      'I am leaving this terminal on and the perimeter post standing. If the egg hatches, I want whoever reads this to know what it came from.',
    ],
  },
  {
    id: 'mandate',
    order: 2,
    title: 'Project DODO — Mandate',
    source: 'SITE-501 · TERMINAL 01',
    body: [
      'Bring back the dodo. Not a lookalike — the bird itself. Extinct before recorded history, and we have a sample that predates it.',
      'The board asked why the dodo. Dr. Halden said: because nobody will mourn a bird they never met. Species come back quietly or not at all.',
      'Budget approved. Containment level 2. The sample is registered as SCP-50109802.',
    ],
  },
  {
    id: 'specimen',
    order: 3,
    title: 'SCP-50109802 — Recovery',
    source: 'SITE-501 · TERMINAL 02',
    body: [
      'Recovered from an ice core at the head of the Frozen Glacier, forty metres down. The core was dated at twice the age of the oldest known fossil.',
      'The tissue is not avian. It is not anything we have a name for. It is dormant, and it is warm.',
      "Dr. Halden's note: 'It does not read as a seed. It reads as a mother.'",
    ],
  },
  {
    id: 'trial',
    order: 4,
    title: 'Trial 14 — The Reaction',
    source: 'SITE-501 · TERMINAL 03',
    body: [
      'The sample took the dodo scaffold and did not stop there. It built a body of its own in ninety seconds.',
      "It has three tongues. One burns. One moves. One breeds. We don't have a protocol for any of them.",
      'Halden wanted to keep going. The board said hold. The board should have said run.',
    ],
  },
  {
    id: 'breach',
    order: 5,
    title: 'Containment Breach — 03:12',
    source: 'SITE-501 · TERMINAL 04',
    body: [
      'Handshake lost at 03:12. Tube 3 is gone from the inside.',
      "The recovery team found Dr. Halden's glasses, his notes, and nothing else. No one in the west wing answered.",
      'Subject is not in the building. Subject is not in the perimeter. Subject is in the trees.',
    ],
  },
  {
    id: 'recovery',
    order: 6,
    title: 'Recovery Order — Site-501',
    source: 'SITE-501 · PERIMETER POST',
    body: [
      "Site-501 is enclosed. Project DODO is suspended. Everything that ever had a name in this building is now 'the subject'.",
      'The Expedition is on standby. If the subject returns to the ruins, the Expedition will not be gentle. If the egg hatches, we will find it.',
      'The dodo was never the mission. The dodo was the excuse.',
    ],
  },
  {
    id: 'prime',
    order: 7,
    title: 'Apex — The Prime',
    source: 'SITE-501 · TERMINAL 05',
    body: [
      "We saw her at the ruin's edge today. Bigger than the report. Plates like basalt, a cold in the air that isn't weather.",
      'She did not attack. She looked through us the way a mother looks for something she lost.',
      "The Apex Dreadgorgon is not a thing we made. She is what came out of the tube — the Prime. And somewhere in the ruins, she's still looking for her last egg.",
    ],
  },
];

export const ARCHIVE_TOTAL = ARCHIVE_ENTRIES.length;

/** Archive entries sorted in reading order (by `order`). */
export function sortedArchiveEntries(): ArchiveEntry[] {
  return [...ARCHIVE_ENTRIES].sort((a, b) => a.order - b.order);
}

export function getArchiveEntry(id: string): ArchiveEntry | null {
  return ARCHIVE_ENTRIES.find((entry) => entry.id === id) ?? null;
}

/** Marks an entry read; returns a new sorted list (and the same list if it was already read). */
export function readArchiveEntry(read: readonly string[], id: string): string[] {
  if (read.includes(id)) return [...read];
  return [...read, id].sort(
    (a, b) => (getArchiveEntry(a)?.order ?? 99) - (getArchiveEntry(b)?.order ?? 99)
  );
}

export function archiveCompletion(read: readonly string[]): { read: number; total: number } {
  const known = new Set(ARCHIVE_ENTRIES.map((entry) => entry.id));
  const count = read.filter((id) => known.has(id)).length;
  return { read: count, total: ARCHIVE_TOTAL };
}

export function archiveComplete(read: readonly string[]): boolean {
  const { read: done, total } = archiveCompletion(read);
  return done >= total;
}

/** The epilogue paragraph shown on the ascension screen. */
export function ascensionEpilogue(read: readonly string[]): string {
  const full = archiveComplete(read);
  if (full) {
    return 'The ruins are quiet now. You have read every page Site-501 ever wrote about you — and the jungle has taken the building back. The Prime is gone. Her last egg is the Glacial Matriarch, and the three tongues are one.';
  }
  return 'The ruins are quiet now. The Prime is gone. Her last egg is the Glacial Matriarch, and the jungle has taken the building back — along with whatever Site-501 never got to write down.';
}
