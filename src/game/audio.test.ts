import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getAmbientProfile } from './audio';
import {
  HUMAN_VOICES,
  HUMAN_VOICE_GROUPS,
  LAB_VOICE_LINES,
  PROFESSOR_VOICES,
  RECORDED_SCREAM_IDS,
  RECORDED_SCREAM_TYPES,
  RESEARCHER_DEATH_LINES,
  RESEARCHER_PANIC_LINES,
  RESEARCHER_VOICES,
  VOICE_CLIP_DIR,
  allProfessorClipIds,
  allHumanClipIds,
  allResearcherClipIds,
  allVoiceClipIds,
  caughtClip,
  eatenClip,
  humanClip,
  humanVoicePack,
  labClip,
  murmurClips,
  panicClip,
  professorVoicePack,
  recordedScreamId,
  researcherDeathClip,
  researcherSlot,
  screamClip,
  voiceClipUrl,
} from './voiceLines';

test('biomes produce distinct dominant ambient beds in clear playing state', () => {
  const canopy = getAmbientProfile({
    biomeId: 'canopy',
    weatherKind: 'clear',
    weatherIntensity: 0,
    phase: 'playing',
    modalFrozen: false,
  });
  const fernglade = getAmbientProfile({
    biomeId: 'fernglade',
    weatherKind: 'clear',
    weatherIntensity: 0,
    phase: 'playing',
    modalFrozen: false,
  });
  const ruins = getAmbientProfile({
    biomeId: 'ruins',
    weatherKind: 'clear',
    weatherIntensity: 0,
    phase: 'playing',
    modalFrozen: false,
  });
  const caldera = getAmbientProfile({
    biomeId: 'caldera',
    weatherKind: 'clear',
    weatherIntensity: 0,
    phase: 'playing',
    modalFrozen: false,
  });
  const glacier = getAmbientProfile({
    biomeId: 'glacier',
    weatherKind: 'clear',
    weatherIntensity: 0,
    phase: 'playing',
    modalFrozen: false,
  });

  assert.equal(canopy.masterScale, 1);
  assert.ok(fernglade.foliageGain > ruins.foliageGain);
  assert.ok(fernglade.chirpRate > caldera.chirpRate);
  assert.ok(ruins.windGain > canopy.windGain);
  assert.ok(ruins.dripRate > 0 && canopy.dripRate === 0);
  assert.ok(caldera.rumbleGain > canopy.rumbleGain);
  assert.ok(caldera.ventRate > 0 && ruins.ventRate === 0);
  assert.ok(glacier.windGain > canopy.windGain);
  assert.equal(canopy.rainGain, 0);
  assert.equal(canopy.fogGain, 0);
});

test('acid_rain and dense_fog dynamically modulate ambient layers and event cadence', () => {
  const clear = getAmbientProfile({
    biomeId: 'canopy',
    weatherKind: 'clear',
    weatherIntensity: 0.9,
    phase: 'playing',
    modalFrozen: false,
  });
  const rain = getAmbientProfile({
    biomeId: 'canopy',
    weatherKind: 'acid_rain',
    weatherIntensity: 0.9,
    phase: 'playing',
    modalFrozen: false,
  });
  const fog = getAmbientProfile({
    biomeId: 'canopy',
    weatherKind: 'dense_fog',
    weatherIntensity: 0.9,
    phase: 'playing',
    modalFrozen: false,
  });

  assert.equal(clear.rainGain, 0);
  assert.ok(rain.rainGain > 0.15);
  assert.equal(rain.fogGain, 0);
  assert.ok(rain.chirpRate < clear.chirpRate);

  assert.ok(fog.fogGain > 0.08);
  assert.equal(fog.rainGain, 0);
  assert.ok(fog.foliageFreq < clear.foliageFreq);
  assert.ok(fog.howlRate > clear.howlRate);
});

test('game phases and modal freeze duck or silence ambient bus cleanly', () => {
  const playing = getAmbientProfile({
    biomeId: 'ruins',
    weatherKind: 'dense_fog',
    weatherIntensity: 0.6,
    phase: 'playing',
    modalFrozen: false,
  });
  const title = getAmbientProfile({
    biomeId: 'ruins',
    weatherKind: 'dense_fog',
    weatherIntensity: 0.6,
    phase: 'title',
    modalFrozen: false,
  });
  const paused = getAmbientProfile({
    biomeId: 'ruins',
    weatherKind: 'dense_fog',
    weatherIntensity: 0.6,
    phase: 'paused',
    modalFrozen: false,
  });
  const modal = getAmbientProfile({
    biomeId: 'ruins',
    weatherKind: 'dense_fog',
    weatherIntensity: 0.6,
    phase: 'playing',
    modalFrozen: true,
  });
  const gameover = getAmbientProfile({
    biomeId: 'ruins',
    weatherKind: 'dense_fog',
    weatherIntensity: 0.6,
    phase: 'gameover',
    modalFrozen: false,
  });

  assert.equal(playing.masterScale, 1);
  assert.ok(title.masterScale > 0 && title.masterScale < playing.masterScale);
  assert.ok(paused.masterScale > 0 && paused.masterScale < title.masterScale);
  assert.equal(modal.masterScale, paused.masterScale);
  assert.equal(gameover.masterScale, 0);
});

test('subterranean cavern and thermal_abyss suppress surface rain/fog and emphasize drips/vents', () => {
  const cavern = getAmbientProfile({
    biomeId: 'cavern',
    weatherKind: 'acid_rain',
    weatherIntensity: 1,
    phase: 'playing',
    modalFrozen: false,
  });
  const abyss = getAmbientProfile({
    biomeId: 'thermal_abyss',
    weatherKind: 'dense_fog',
    weatherIntensity: 1,
    phase: 'playing',
    modalFrozen: false,
  });

  assert.equal(cavern.rainGain, 0);
  assert.equal(cavern.fogGain, 0);
  assert.ok(cavern.dripRate > 0);
  assert.equal(cavern.chirpRate, 0);

  assert.equal(abyss.rainGain, 0);
  assert.equal(abyss.fogGain, 0);
  assert.ok(abyss.rumbleGain > cavern.rumbleGain);
  assert.ok(abyss.ventRate > cavern.ventRate);
});

test('high_canopy and sky_ledges elevate wind beds and respond to storm weather', () => {
  const canopy = getAmbientProfile({
    biomeId: 'canopy',
    weatherKind: 'clear',
    weatherIntensity: 0,
    phase: 'playing',
    modalFrozen: false,
  });
  const highCanopy = getAmbientProfile({
    biomeId: 'high_canopy',
    weatherKind: 'clear',
    weatherIntensity: 0,
    phase: 'playing',
    modalFrozen: false,
  });
  const skyLedges = getAmbientProfile({
    biomeId: 'sky_ledges',
    weatherKind: 'acid_rain',
    weatherIntensity: 0.8,
    phase: 'playing',
    modalFrozen: false,
  });

  assert.ok(highCanopy.windGain > canopy.windGain);
  assert.ok(skyLedges.windGain > highCanopy.windGain);
  assert.ok(skyLedges.rainGain > 0);
  assert.ok(skyLedges.howlRate >= highCanopy.howlRate);
});

test('professor voice lines are well-formed and every clip ships', () => {
  // Four professors, three survivor voices, non-empty line sets.
  assert.equal(PROFESSOR_VOICES.length, 4);
  assert.equal(RESEARCHER_VOICES.length, 3);
  assert.ok(LAB_VOICE_LINES.length >= 8);
  assert.ok(RESEARCHER_PANIC_LINES.length >= 4);
  assert.ok(RESEARCHER_DEATH_LINES.length >= 2, 'survivors have death screams too');
  assert.deepEqual(
    PROFESSOR_VOICES.map((p) => p.id).sort(),
    ['halden', 'lindqvist', 'osei', 'park']
  );

  for (const pack of PROFESSOR_VOICES) {
    assert.ok(pack.voice.startsWith('en-'), `${pack.id} has an English TTS voice`);
    assert.ok(pack.murmurs.length >= 2, `${pack.id} mutters at his bench`);
    assert.ok(pack.yells.length >= 2, `${pack.id} yells while fleeing`);
    for (const line of [...pack.murmurs, ...pack.yells, pack.scream, pack.caught, pack.eaten]) {
      assert.ok(line.text.trim().length > 0, `${pack.id}: every line has caption text`);
      assert.ok((line.say ?? line.text).trim().length > 0, `${pack.id}: every line has spoken text`);
    }
  }
  for (const line of [...LAB_VOICE_LINES, ...RESEARCHER_PANIC_LINES, ...RESEARCHER_DEATH_LINES]) {
    assert.ok(line.text.trim().length > 0, 'lab/panic/death line has caption text');
    assert.ok((line.say ?? line.text).trim().length > 0, 'lab/panic/death line has spoken text');
  }

  // Clip ids are unique and deterministic; the helpers wrap indices safely.
  const ids = allVoiceClipIds();
  assert.equal(new Set(ids).size, ids.length, 'clip ids are unique');
  assert.equal(
    allProfessorClipIds().length,
    PROFESSOR_VOICES.reduce((n, p) => n + p.murmurs.length + p.yells.length + 3, 0)
  );
  assert.equal(
    allResearcherClipIds().length,
    (LAB_VOICE_LINES.length + RESEARCHER_PANIC_LINES.length + RESEARCHER_DEATH_LINES.length) *
      RESEARCHER_VOICES.length
  );
  assert.equal(labClip(0, 0).id, 'lab_1_0');
  assert.equal(panicClip(0, 2).id, 'panic_1_2');
  assert.equal(researcherDeathClip(0, 2).id, 'die_1_2');
  assert.equal(professorVoicePack('halden')?.name, 'Dr. Halden');
  assert.equal(professorVoicePack('nobody'), undefined);
  assert.equal(murmurClips(professorVoicePack('halden')!).length, 3);
  assert.equal(screamClip(professorVoicePack('park')!).id, 'park_scream');
  assert.equal(caughtClip(professorVoicePack('lindqvist')!).id, 'lindqvist_caught');
  assert.equal(eatenClip(professorVoicePack('osei')!).id, 'osei_eaten');
  assert.equal(eatenClip(professorVoicePack('osei')!).text, 'NOOO—!');
  assert.equal(voiceClipUrl('halden_scream'), './voices/halden_scream.mp3');
  assert.equal(VOICE_CLIP_DIR, './voices');
  assert.equal(researcherSlot(0), 1);
  assert.ok(researcherSlot(1) >= 0 && researcherSlot(1) < RESEARCHER_VOICES.length);
  // Out-of-range indices wrap instead of producing a missing clip.
  assert.equal(labClip(LAB_VOICE_LINES.length, 0).id, 'lab_1_0');
  assert.equal(panicClip(-1, 0).id, `panic_${RESEARCHER_PANIC_LINES.length}_0`);
  assert.equal(
    researcherDeathClip(RESEARCHER_DEATH_LINES.length, 1).id,
    `die_1_1`
  );

  // Recorded scream layers (the owner's recording): 4 professors x 3 types,
  // deterministic ids, kept separate from the TTS line ids.
  assert.deepEqual([...RECORDED_SCREAM_TYPES].sort(), ['dying', 'scream', 'shriek']);
  assert.equal(RECORDED_SCREAM_IDS.length, PROFESSOR_VOICES.length * RECORDED_SCREAM_TYPES.length);
  assert.equal(new Set(RECORDED_SCREAM_IDS).size, RECORDED_SCREAM_IDS.length, 'recorded scream ids are unique');
  for (const prof of PROFESSOR_VOICES) {
    for (const type of RECORDED_SCREAM_TYPES) {
      const id = recordedScreamId(prof.id, type);
      assert.ok(id.startsWith(`rec_${prof.id}_`), 'recorded scream id names its professor');
      assert.ok(!ids.includes(id), 'recorded scream ids stay separate from the TTS ids');
      assert.ok(RECORDED_SCREAM_IDS.includes(id));
    }
  }
  assert.equal(recordedScreamId('park', 'dying'), 'rec_park_dying');

  // Jungle-camp humans: vlogger, camper and adventure hunter, each with idle / alert /
  // hype / caught lines read in their own TTS voice; deterministic clip ids and files.
  assert.equal(HUMAN_VOICES.length, 3);
  assert.deepEqual(HUMAN_VOICES.map((h) => h.id).sort(), ['adventurer', 'camper', 'vlogger']);
  assert.deepEqual([...HUMAN_VOICE_GROUPS].sort(), ['alert', 'caught', 'hype', 'idle']);
  for (const human of HUMAN_VOICES) {
    assert.ok(human.voice.startsWith('en-'), `${human.id} has an English TTS voice`);
    assert.equal(humanVoicePack(human.id)?.name, human.name);
    for (const group of ['idle', 'alert', 'hype', 'caught'] as const) {
      assert.ok(human[group].length >= 1, `${human.id} has ${group} lines`);
      for (const line of human[group]) {
        assert.ok(line.text.trim().length > 0, `${human.id} ${group}: caption text`);
        assert.ok((line.say ?? line.text).trim().length > 0, `${human.id} ${group}: spoken text`);
      }
    }
    assert.equal(humanClip(human, 'alert', 0).id, `${human.id}_alert_1`);
    assert.equal(humanClip(human, 'idle', human.idle.length).id, `${human.id}_idle_1`);
  }
  const humanIds = allHumanClipIds();
  assert.equal(humanIds.length, HUMAN_VOICES.reduce((n, h) => n + h.idle.length + h.alert.length + h.hype.length + h.caught.length, 0));
  assert.equal(new Set(humanIds).size, humanIds.length, 'human clip ids are unique');
  for (const id of humanIds) assert.ok(!ids.includes(id) && !RECORDED_SCREAM_IDS.includes(id), 'human ids stay separate from the other sets');
  assert.equal(humanVoicePack('nobody'), undefined);

  // Every clip the game can ask for ships in public/voices/ (TTS lines + recorded
  // screams + human lines; the game falls back to the synthesised voice if one is
  // missing, but tests guard the set).
  const dir = fileURLToPath(new URL('../../public/voices/', import.meta.url));
  const allShippedIds = [...ids, ...RECORDED_SCREAM_IDS, ...humanIds];
  const missing = allShippedIds.filter((id) => !existsSync(`${dir}${id}.mp3`));
  assert.deepEqual(missing, [], `missing voice clips: ${missing.join(', ')}`);
  // ... and no stale clips are left behind after a line is renamed or removed.
  const shipped = readdirSync(dir)
    .filter((f) => f.endsWith('.mp3'))
    .map((f) => f.replace(/\.mp3$/, ''));
  assert.deepEqual(
    shipped.filter((f) => !allShippedIds.includes(f)),
    [],
    'stale voice clips not referenced by voice-lines.json, the recorded scream set or the human cast'
  );
});
