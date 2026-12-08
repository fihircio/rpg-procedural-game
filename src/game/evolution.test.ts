import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBroodStats,
  computeMatriarchStats,
  createDefaultAppearance,
  createInitialEvolutionState,
  getUpgradeCost,
  purchaseUpgrade,
  resolveEvolvedForm,
  sanitizeAppearance,
} from './evolution';

test('evolution upgrade purchases spend biomass, respect max caps, and reject insufficient biomass', () => {
  let state = createInitialEvolutionState();
  let biomass = 45;

  const cost1 = getUpgradeCost('broodSpeed', state.broodSpeed);
  assert.equal(cost1, 18);

  const buy1 = purchaseUpgrade(state, biomass, 'broodSpeed');
  assert.equal(buy1.purchased, true);
  assert.equal(buy1.nextBiomass, 27);
  state = buy1.nextState;
  biomass = buy1.nextBiomass;

  // Next level costs 30 > 27 -> should reject
  const failBuy = purchaseUpgrade(state, biomass, 'broodSpeed');
  assert.equal(failBuy.purchased, false);
  assert.equal(failBuy.nextBiomass, 27);
  assert.equal(failBuy.nextState.broodSpeed, 1);

  // Max out broodCap (3 levels)
  biomass = 500;
  for (let i = 0; i < 4; i++) {
    const res = purchaseUpgrade(state, biomass, 'broodCap');
    state = res.nextState;
    biomass = res.nextBiomass;
  }
  assert.equal(state.broodCap, 3);
  assert.equal(getUpgradeCost('broodCap', state.broodCap), null);
});

test('brood upgrades measurably increase speed, DPS, vitality, and swarm capacity', () => {
  const base = computeBroodStats(createInitialEvolutionState());
  const evolved = computeBroodStats({
    ...createInitialEvolutionState(),
    broodSpeed: 3,
    broodDps: 4,
    broodCap: 2,
  });

  assert.ok(evolved.chaseSpeed > base.chaseSpeed);
  assert.ok(evolved.followSpeed > base.followSpeed);
  assert.ok(evolved.dps > base.dps * 2.5);
  assert.ok(evolved.droneDamage > base.droneDamage);
  assert.ok(evolved.maxHp > base.maxHp);
  assert.equal(evolved.maxBrood, base.maxBrood + 2);
  assert.ok(evolved.eggHatchTime < base.eggHatchTime);
});

test('3-branch Tier 3 evolutions unlock distinct Apex forms and bonuses', () => {
  let pyre = createInitialEvolutionState();
  let bio = 500;
  for (let i = 0; i < 3; i++) {
    const r = purchaseUpgrade(pyre, bio, 'thermalBranch');
    pyre = r.nextState;
    bio = r.nextBiomass;
  }
  assert.equal(resolveEvolvedForm(pyre), 'pyre_maw');
  const pyreStats = computeMatriarchStats(pyre, createDefaultAppearance());
  assert.equal(pyreStats.instantWoodDestruction, true);
  assert.ok(pyreStats.thermalRangeTotal > 300);

  let stalker = createInitialEvolutionState();
  bio = 500;
  for (let i = 0; i < 3; i++) {
    const r = purchaseUpgrade(stalker, bio, 'mobilityBranch');
    stalker = r.nextState;
    bio = r.nextBiomass;
  }
  assert.equal(resolveEvolvedForm(stalker), 'stalker_arachnid');
  const stalkerStats = computeMatriarchStats(stalker, createDefaultAppearance());
  assert.equal(stalkerStats.silentMovement, true);
  assert.equal(stalkerStats.noiseMultiplier, 0);
  assert.equal(stalkerStats.leapDamageMultiplier, 2.2);

  let matriarch = createInitialEvolutionState();
  bio = 500;
  for (let i = 0; i < 3; i++) {
    const r = purchaseUpgrade(matriarch, bio, 'broodBranch');
    matriarch = r.nextState;
    bio = r.nextBiomass;
  }
  assert.equal(resolveEvolvedForm(matriarch), 'brood_matriarch');
  const broodStats = computeBroodStats(matriarch);
  assert.equal(broodStats.doubleDroneEggs, true);
  assert.ok(broodStats.droneDamage >= 40);
});

test('matriarch body growth and abdomen/torso appearance customization expand scale, range, and sanitize bounds', () => {
  const appearance = sanitizeAppearance({
    bodyScale: 2.5,
    tailScale: 0.2,
    torsoLength: 2.4,
    abdomenPosture: -0.9,
    crestStyle: 'crown',
    clawStyle: 'scythe',
    carapaceColor: '#362022',
    accentColor: 'invalid-color',
    features: { wingFins: true, mandibles: true, chitinPlates: true, thermalSac: false },
  });

  assert.equal(appearance.bodyScale, 1.45);
  assert.equal(appearance.tailScale, 0.8);
  assert.equal(appearance.torsoLength, 1.55);
  assert.equal(appearance.abdomenPosture, -0.35);
  assert.equal(appearance.crestStyle, 'crown');
  assert.equal(appearance.clawStyle, 'scythe');
  assert.equal(appearance.carapaceColor, '#362022');
  assert.equal(appearance.accentColor, createDefaultAppearance().accentColor);
  assert.equal(appearance.features.wingFins, true);
  assert.equal(appearance.features.mandibles, true);
  assert.equal(appearance.features.chitinPlates, true);
  assert.equal(appearance.features.thermalSac, false);

  const stats = computeMatriarchStats(
    { ...createInitialEvolutionState(), bodyGrowth: 3 },
    appearance
  );
  assert.ok(stats.scaleMultiplier > 1.4);
  assert.equal(stats.maxHpBonus, 45);
  assert.equal(stats.slashDamageBonus, 18);
  assert.ok(stats.slashRangeTotal > 135);
});

test('model-sheet anatomical sub-configs validate choices and clamp morph targets', () => {
  const custom = sanitizeAppearance({
    face: {
      mawOpenAmount: 1.5,
      crestScale: 0.1,
      crestFeathering: 0.75,
      finScale: 2.5,
      finColor: '#22c55e',
      finAngle: -0.2,
      headCrown: true,
      longNeck: true,
      eyeSize: 3.0,
      eyeDepth: 0.8,
      pupilColor: 'bad-hex',
    },
    midBody: {
      enabled: false,
      segmentLength: 2.1,
      shortArmsEnabled: true,
      shortArmLength: 0.2,
      shortArmHandScale: 1.5,
      shortArmClawSharpness: 1.6,
    },
    torso: {
      ribMembraneVisible: false,
      ribMembraneColor: '#b91c1c',
      dorsalSpikeDensity: 14,
      dorsalSpikeLength: 1.4,
      dorsalSpikeCurve: 0.6,
      spiderLimbsCount: 8,
      spiderLimbLength: 1.3,
      spiderLimbArticulation: 1.1,
    },
    abdomen: {
      widenAbdomen: true,
      abdomenLength: 3.1,
      broodSacScale: 1.4,
      broodSacWidth: 2.5,
      broodSacDepth: 0.2,
      broodSacSymmetry: -0.9,
      broodSacProximity: 1.2,
      broodContents: 'hatching',
      eggColor: '#a3e635',
      eggTexture: 'crystalline',
      rearScaleLength: 1.5,
      rearScaleSerration: 0.9,
      birthingSacEnabled: false,
      birthingSacScale: 2.4,
      birthingSacOffset: -0.9,
      birthingTransferActive: false,
    },
    tail: {
      segmentCount: 15,
      dramaticExtension: 0.95,
      maceEnabled: true,
      knifeEndEnabled: true,
      maceSize: 1.6,
      maceSpikeCount: 20,
    },
    limbs: {
      forelimbType: 'raptorial_2finger',
      hindLegType: 'digitigrade',
      nonSlipPadVisible: true,
      nonSlipPadTexture: 'suction',
    },
  });

  assert.equal(custom.face.mawOpenAmount, 1);
  assert.equal(custom.face.mawState, 'open');
  assert.equal(custom.face.crestScale, 0.5);
  assert.equal(custom.face.finScale, 1.8);
  assert.equal(custom.face.finAngle, 0);
  assert.equal(custom.face.headCrown, true);
  assert.equal(custom.face.longNeck, true);
  assert.equal(createDefaultAppearance().face.headCrown, false);
  assert.equal(createDefaultAppearance().face.longNeck, false);
  assert.equal(custom.face.eyeSize, 2.0);
  assert.equal(custom.face.pupilColor, createDefaultAppearance().face.pupilColor);

  assert.equal(custom.midBody.enabled, false);
  assert.equal(custom.midBody.segmentLength, 1.6);
  assert.equal(custom.midBody.shortArmLength, 0.5);

  assert.equal(custom.torso.ribMembraneVisible, false);
  assert.equal(custom.torso.dorsalSpikeDensity, 10);
  assert.equal(custom.torso.spiderLimbsCount, 8);

  assert.equal(custom.abdomen.widenAbdomen, true);
  assert.equal(custom.abdomen.abdomenLength, 2.2);
  assert.equal(custom.abdomen.broodSacWidth, 1.85);
  assert.equal(custom.abdomen.broodSacDepth, 0.55);
  assert.equal(custom.abdomen.broodSacSymmetry, -0.5);
  assert.equal(custom.abdomen.broodSacProximity, 0.5);
  assert.equal(custom.abdomen.broodContents, 'hatching');
  assert.equal(custom.abdomen.eggTexture, 'crystalline');
  assert.equal(custom.abdomen.birthingSacEnabled, false);
  assert.equal(custom.abdomen.birthingSacScale, 1.65);
  assert.equal(custom.abdomen.birthingSacOffset, -0.4);
  assert.equal(custom.abdomen.birthingTransferActive, false);
  const defAbd = createDefaultAppearance().abdomen;
  assert.equal(defAbd.birthingSacEnabled, true);
  assert.equal(defAbd.birthingSacScale, 1.0);
  assert.equal(defAbd.birthingSacOffset, 0.0);
  assert.equal(defAbd.birthingTransferActive, true);

  assert.equal(custom.tail.segmentCount, 12);
  assert.equal(custom.tail.dramaticExtension, 0.95);
  assert.equal(custom.tail.knifeEndEnabled, true);
  assert.equal(custom.tail.maceSpikeCount, 16);

  assert.equal(custom.limbs.forelimbType, 'raptorial_2finger');
  assert.equal(custom.limbs.hindLegType, 'digitigrade');
  assert.equal(custom.limbs.nonSlipPadTexture, 'suction');
});

test('3D rig shows 1 leg pair at default torsoLength, 2 pairs when extended, and 3 pairs at maximum', async () => {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const fakeCtx = new Proxy(
    {},
    {
      get: (_t, prop) =>
        prop === 'createImageData'
          ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
          : prop === 'createRadialGradient' || prop === 'createLinearGradient'
            ? () => ({ addColorStop: () => {} })
            : () => {},
    }
  );
  (globalThis as Record<string, unknown>).document = {
    createElement: () => ({ width: 256, height: 256, getContext: () => fakeCtx }),
  };

  try {
    const { buildEgg3D, buildXenogorgon3DMesh, createSharedTextures } = await import('./models3d');
    const textures = createSharedTextures(1);
    const evo = createInitialEvolutionState();
    const base = createDefaultAppearance();

    const rigDefault = buildXenogorgon3DMesh({ ...base, torsoLength: 1.0 }, evo, textures);
    assert.equal(rigDefault.legPairs.length, 1);

    const rigExtended = buildXenogorgon3DMesh({ ...base, torsoLength: 1.35 }, evo, textures);
    assert.equal(rigExtended.legPairs.length, 2);

    const rigMax = buildXenogorgon3DMesh({ ...base, torsoLength: 1.55 }, evo, textures);
    assert.equal(rigMax.legPairs.length, 3);

    rigMax.root.traverse((obj) => {
      const geo = (obj as { geometry?: { computeBoundingSphere: () => void; boundingSphere?: { radius: number } | null } }).geometry;
      if (geo) {
        geo.computeBoundingSphere();
        assert.ok(Number.isFinite(geo.boundingSphere?.radius ?? NaN));
      }
    });

    // Validate Secondary Birthing Sac (Sac 2) + Transfer Canal when enabled & disabled
    assert.ok(rigDefault.birthingSacGroup, 'birthingSacGroup should exist by default');
    assert.equal(rigDefault.eggSocket.parent, rigDefault.birthingSacGroup);
    rigDefault.animate({
      time: 1.2,
      dt: 0.016,
      gaitPhase: 0.5,
      tailPhase: 0.3,
      speedRatio: 0.2,
      slashTimer: 0,
      slashDir: 1,
      isBreathing: false,
      hitFlash: 0,
      eggLayProgress: 0.45,
      sacTransferStage: 'transferring',
      sacTransferProgress: 0.75,
      sacTransferMode: 'drone',
    });
    rigDefault.animate({
      time: 1.8,
      dt: 0.016,
      gaitPhase: 0.6,
      tailPhase: 0.4,
      speedRatio: 0.1,
      slashTimer: 0,
      slashDir: 1,
      isBreathing: false,
      hitFlash: 0,
      eggLayProgress: 0.78,
      sacTransferStage: 'birthing',
      sacTransferProgress: 0.65,
      sacTransferMode: 'standard',
    });

    // Validate dedicated 15-second 'birth' preview animation (canal -> Sac 2 -> live newborn egg emergence)
    const newbornObj = rigDefault.eggSocket.getObjectByName('emergingNewborn');
    assert.ok(newbornObj, 'emergingNewborn child should exist under eggSocket');

    rigDefault.animate({
      time: 2.0, // 2/15s -> canal transfer
      dt: 0.016,
      gaitPhase: 0.1,
      tailPhase: 0.1,
      speedRatio: 0,
      slashTimer: 0,
      slashDir: 1,
      isBreathing: false,
      hitFlash: 0,
      previewAnim: 'birth',
    });
    assert.equal(newbornObj.visible, false, 'newborn stays hidden during 0-6s canal transfer');

    rigDefault.animate({
      time: 9.0, // 9/15s -> Sac 2 gestation
      dt: 0.016,
      gaitPhase: 0.2,
      tailPhase: 0.2,
      speedRatio: 0,
      slashTimer: 0,
      slashDir: 1,
      isBreathing: false,
      hitFlash: 0,
      previewAnim: 'birth',
    });
    assert.equal(newbornObj.visible, false, 'newborn stays inside Sac 2 during 6-12s gestation');

    rigDefault.animate({
      time: 13.0, // 13/15s = 0.867 -> crowning live newborn egg
      dt: 0.016,
      gaitPhase: 0.3,
      tailPhase: 0.2,
      speedRatio: 0,
      slashTimer: 0,
      slashDir: 1,
      isBreathing: false,
      hitFlash: 0,
      previewAnim: 'birth',
    });
    assert.equal(newbornObj.visible, true, 'live newborn egg becomes visible while crowning at 12-15s');

    // Validate articulated 3D dropped egg hatching & shell-burst animation
    const eggHandle = buildEgg3D('drone', textures);
    const petal0 = eggHandle.root.getObjectByName('eggShellPetal0');
    const embryoObj = eggHandle.root.getObjectByName('eggEmbryo');
    assert.ok(petal0 && embryoObj, 'buildEgg3D should expose articulated shell petals and inner embryo');

    eggHandle.animate({ time: 0.2, age: 0.2, hatchProgress: 0.15, pulsePhase: 0, isLiveNewborn: true });
    assert.ok(Math.abs(petal0.rotation.z) < 1e-6, 'egg petals stay closed early in incubation');
    assert.equal(embryoObj.visible, true);

    eggHandle.animate({ time: 2.5, age: 2.5, hatchProgress: 0.9, pulsePhase: 0, isLiveNewborn: true });
    assert.ok(petal0.rotation.z < -0.2, 'egg petals pry outward as hatching approaches');
    assert.equal(embryoObj.visible, true);

    eggHandle.animate({ time: 3.1, age: 3.1, hatchProgress: 1.0, burstProgress: 0.6, pulsePhase: 0 });
    assert.ok(petal0.rotation.z < -1.0, 'egg petals burst wide open after hatching');
    assert.equal(embryoObj.visible, false);

    eggHandle.root.traverse((obj) => {
      const geo = (obj as { geometry?: { computeBoundingSphere: () => void; boundingSphere?: { radius: number } | null } }).geometry;
      if (geo) {
        geo.computeBoundingSphere();
        assert.ok(Number.isFinite(geo.boundingSphere?.radius ?? NaN));
      }
    });

    rigDefault.root.traverse((obj) => {
      const geo = (obj as { geometry?: { computeBoundingSphere: () => void; boundingSphere?: { radius: number } | null } }).geometry;
      if (geo) {
        geo.computeBoundingSphere();
        assert.ok(Number.isFinite(geo.boundingSphere?.radius ?? NaN));
      }
    });

    const rigSingleSac = buildXenogorgon3DMesh(
      {
        ...base,
        abdomen: {
          ...base.abdomen,
          birthingSacEnabled: false,
        },
      },
      evo,
      textures
    );
    assert.equal(rigSingleSac.birthingSacGroup, undefined);
    assert.equal(rigSingleSac.eggSocket.parent, rigSingleSac.rearAbdomenPivot);
    rigSingleSac.root.traverse((obj) => {
      const geo = (obj as { geometry?: { computeBoundingSphere: () => void; boundingSphere?: { radius: number } | null } }).geometry;
      if (geo) {
        geo.computeBoundingSphere();
        assert.ok(Number.isFinite(geo.boundingSphere?.radius ?? NaN));
      }
    });
  } finally {
    if (prevDoc === undefined) {
      delete (globalThis as Record<string, unknown>).document;
    } else {
      (globalThis as Record<string, unknown>).document = prevDoc;
    }
  }
});


