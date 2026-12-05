import test from 'node:test';
import assert from 'node:assert/strict';
import { getAmbientProfile } from './audio';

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
