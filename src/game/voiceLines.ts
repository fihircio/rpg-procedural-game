/**
 * The professors' spoken lines and the voice casts that read them.
 *
 * Data lives in `voice-lines.json` (single source of truth — edit text there and
 * run `python scripts/generate-voices.py` to rebuild `public/voices/*.mp3`).
 * Captions show `text`; the neural voice speaks `say` (defaults to `text`).
 *
 * Clip ids are deterministic:
 *   professor: `<profId>_murmur_<n>`, `<profId>_yell_<n>`, `<profId>_scream`, `<profId>_caught`, `<profId>_eaten`
 *   researcher: `lab_<line>_<slot>`, `panic_<line>_<slot>`, `die_<line>_<slot>` (slot = one of the three survivor voices)
 *   recorded scream layers (not TTS — the owner's recording): `rec_<profId>_shriek`, `rec_<profId>_scream`, `rec_<profId>_dying`
 *   jungle-camp humans: `<humanId>_<idle|alert|hype|caught>_<n>` (vlogger / camper / adventurer)
 */
import raw from './voice-lines.json';

export interface VoiceLine {
  /** Caption shown in the game. */
  text: string;
  /** What the TTS voice actually says (defaults to `text` when absent). */
  say?: string;
}

export interface ClippedVoiceLine {
  /** File name (without folder/extension) under `public/voices/`. */
  id: string;
  text: string;
  say: string;
}

export interface ProfessorVoicePack {
  id: string;
  name: string;
  voice: string;
  rate: string;
  pitch: string;
  volume: string;
  /** Pitch (Hz) used by the synthesised fallback if the clip cannot be loaded. */
  fallbackPitch: number;
  murmurs: VoiceLine[];
  yells: VoiceLine[];
  scream: VoiceLine;
  /** Short sharp cry as the tongue latches on. */
  caught: VoiceLine;
  /** The loud dying scream as the professor is eaten. */
  eaten: VoiceLine;
}

export interface ResearcherVoice {
  slot: number;
  voice: string;
  rate: string;
  pitch: string;
  volume: string;
  fallbackPitch: number;
}

export const PROFESSOR_VOICES: ProfessorVoicePack[] = raw.professors as unknown as ProfessorVoicePack[];
export const RESEARCHER_VOICES: ResearcherVoice[] = raw.researchers as unknown as ResearcherVoice[];
export const LAB_VOICE_LINES: VoiceLine[] = raw.labLines as unknown as VoiceLine[];
export const RESEARCHER_PANIC_LINES: VoiceLine[] = raw.panicLines as unknown as VoiceLine[];
export const RESEARCHER_DEATH_LINES: VoiceLine[] = raw.researcherDeaths as unknown as VoiceLine[];

/**
 * Folder (document-relative) that holds the generated mp3 clips. Kept relative
 * (no leading slash) so the built game works from a subdirectory such as an
 * itch.io HTML5 upload.
 */
export const VOICE_CLIP_DIR = './voices';

export function voiceClipUrl(id: string): string {
  return `${VOICE_CLIP_DIR}/${id}.mp3`;
}

function withId(id: string, line: VoiceLine): ClippedVoiceLine {
  return { id, text: line.text, say: line.say ?? line.text };
}

export function professorVoicePack(id: string): ProfessorVoicePack | undefined {
  return PROFESSOR_VOICES.find((pack) => pack.id === id);
}

export function murmurClips(pack: ProfessorVoicePack): ClippedVoiceLine[] {
  return pack.murmurs.map((line, i) => withId(`${pack.id}_murmur_${i + 1}`, line));
}

export function yellClips(pack: ProfessorVoicePack): ClippedVoiceLine[] {
  return pack.yells.map((line, i) => withId(`${pack.id}_yell_${i + 1}`, line));
}

export function screamClip(pack: ProfessorVoicePack): ClippedVoiceLine {
  return withId(`${pack.id}_scream`, pack.scream);
}

export function caughtClip(pack: ProfessorVoicePack): ClippedVoiceLine {
  return withId(`${pack.id}_caught`, pack.caught);
}

export function eatenClip(pack: ProfessorVoicePack): ClippedVoiceLine {
  return withId(`${pack.id}_eaten`, pack.eaten);
}

/** Which of the three survivor voices a researcher uses (stable for the run). */
export function researcherSlot(speakerId: number): number {
  const count = Math.max(1, RESEARCHER_VOICES.length);
  return (((Math.floor(speakerId) + 1) % count) + count) % count;
}

function wrapIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return ((Math.floor(index) % length) + length) % length;
}

export function labClip(lineIndex: number, slot: number): ClippedVoiceLine {
  const i = wrapIndex(lineIndex, LAB_VOICE_LINES.length);
  return withId(`lab_${i + 1}_${slot}`, LAB_VOICE_LINES[i]);
}

export function panicClip(lineIndex: number, slot: number): ClippedVoiceLine {
  const i = wrapIndex(lineIndex, RESEARCHER_PANIC_LINES.length);
  return withId(`panic_${i + 1}_${slot}`, RESEARCHER_PANIC_LINES[i]);
}

/** The loud dying scream when a survivor is eaten in the run. */
export function researcherDeathClip(lineIndex: number, slot: number): ClippedVoiceLine {
  const i = wrapIndex(lineIndex, RESEARCHER_DEATH_LINES.length);
  return withId(`die_${i + 1}_${slot}`, RESEARCHER_DEATH_LINES[i]);
}

/** Every clip id the breakout's four professors use. */
export function allProfessorClipIds(): string[] {
  const ids: string[] = [];
  for (const pack of PROFESSOR_VOICES) {
    for (const line of murmurClips(pack)) ids.push(line.id);
    for (const line of yellClips(pack)) ids.push(line.id);
    ids.push(screamClip(pack).id, caughtClip(pack).id, eatenClip(pack).id);
  }
  return ids;
}

/** Every clip id the Site-501 researchers use (calm lab mutterings + panic lines + death screams). */
export function allResearcherClipIds(): string[] {
  const ids: string[] = [];
  for (let i = 0; i < LAB_VOICE_LINES.length; i++) {
    for (const voice of RESEARCHER_VOICES) ids.push(labClip(i, voice.slot).id);
  }
  for (let i = 0; i < RESEARCHER_PANIC_LINES.length; i++) {
    for (const voice of RESEARCHER_VOICES) ids.push(panicClip(i, voice.slot).id);
  }
  for (let i = 0; i < RESEARCHER_DEATH_LINES.length; i++) {
    for (const voice of RESEARCHER_VOICES) ids.push(researcherDeathClip(i, voice.slot).id);
  }
  return ids;
}

export function allVoiceClipIds(): string[] {
  return [...allProfessorClipIds(), ...allResearcherClipIds()];
}

/* ----------------------- recorded scream layers -------------------------- */

/**
 * Recorded screams from the owner's voice recording, layered over the TTS words in
 * the prologue breakout. They are NOT generated by edge-tts: `scripts/process-screams.py`
 * cuts the recording into takes, pitches them per professor and shapes them to the
 * game's voice-clip loudness (see the README section "Recorded screams").
 *
 *   shriek  the tongue latches on          (~0.5–0.7 s, one take per professor)
 *   scream  dragged toward the maw         (~0.9–1.3 s, the "about to be eaten" beat)
 *   dying   the chomp — the long dying wail (~2.2–2.8 s, all four from the long take)
 */
export type RecordedScreamType = 'shriek' | 'scream' | 'dying';
export const RECORDED_SCREAM_TYPES: RecordedScreamType[] = ['shriek', 'scream', 'dying'];

/** Clip id for a recorded scream layer in `public/voices/` (e.g. `rec_park_dying`). */
export function recordedScreamId(profId: string, type: RecordedScreamType): string {
  return `rec_${profId}_${type}`;
}

/** All 12 recorded scream clip ids the breakout preloads and layers (4 professors × 3 types). */
export const RECORDED_SCREAM_IDS: string[] = PROFESSOR_VOICES.flatMap((p) =>
  RECORDED_SCREAM_TYPES.map((type) => recordedScreamId(p.id, type))
);

/* -------------------------- jungle-camp humans --------------------------- */

/**
 * The campers, livestreamers and adventure hunters around the Jungle Campsite.
 * Each speaker has four line groups, read in the speaker's own TTS voice:
 *   idle   calm chatter around the tents / hunting small game
 *   alert  startled (camper) / goes live (vlogger) / finds the weird creature (adventurer)
 *   hype   streaming hype / shouting while firing
 *   caught the line as they are eaten
 * Clip ids: `<humanId>_<idle|alert|hype|caught>_<n>` (e.g. `vlogger_alert_1`).
 */
export type HumanVoiceGroup = 'idle' | 'alert' | 'hype' | 'caught';
export const HUMAN_VOICE_GROUPS: HumanVoiceGroup[] = ['idle', 'alert', 'hype', 'caught'];

export interface HumanVoicePack {
  id: string;
  name: string;
  kind: 'vlogger' | 'camper' | 'adventurer';
  voice: string;
  rate?: string;
  pitch?: string;
  volume?: string;
  /** Pitch (Hz) for the synthesised fallback when a clip cannot be loaded. */
  fallbackPitch: number;
  /** Calm chatter at the camp / while out hunting. */
  idle: VoiceLine[];
  /** Startled, going live, or finding the weird creature. */
  alert: VoiceLine[];
  /** Streaming hype / shouting while firing. */
  hype: VoiceLine[];
  /** The line as they are caught and eaten. */
  caught: VoiceLine[];
}

export const HUMAN_VOICES: HumanVoicePack[] = raw.humans as unknown as HumanVoicePack[];

export function humanVoicePack(id: string): HumanVoicePack | undefined {
  return HUMAN_VOICES.find((h) => h.id === id);
}

export function humanClips(pack: HumanVoicePack, group: HumanVoiceGroup): ClippedVoiceLine[] {
  return pack[group].map((line, i) => withId(`${pack.id}_${group}_${i + 1}`, line));
}

export function humanClip(pack: HumanVoicePack, group: HumanVoiceGroup, lineIndex: number): ClippedVoiceLine {
  const lines = pack[group];
  const i = wrapIndex(lineIndex, lines.length);
  return withId(`${pack.id}_${group}_${i + 1}`, lines[i]);
}

/** Every clip id the jungle-camp humans use (3 speakers × idle/alert/hype/caught). */
export function allHumanClipIds(): string[] {
  const ids: string[] = [];
  for (const pack of HUMAN_VOICES) {
    for (const group of HUMAN_VOICE_GROUPS) {
      for (const line of humanClips(pack, group)) ids.push(line.id);
    }
  }
  return ids;
}
