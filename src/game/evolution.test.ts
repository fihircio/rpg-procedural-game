import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AFFINITY_REQUIREMENT_BY_LEVEL,
  EVOLUTION_UPGRADES,
  canActivateForm,
  canPurchaseUpgrade,
  commitLineage,
  computeBroodStats,
  computeMatriarchStats,
  createDefaultAppearance,
  createInitialAffinity,
  createInitialEvolutionState,
  getAffinityRequirement,
  getUpgradeAffinityPath,
  getUpgradeBlockReason,
  getUpgradeCost,
  grantAffinity,
  isLineageLocked,
  purchaseUpgrade,
  resolveEvolvedForm,
  sanitizeAppearance,
} from './evolution';
import type {
  AffinityPath,
  CharacterAppearance,
  EvolutionState,
  ForelimbType,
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

  // Second level needs the lineage affinity on top of biomass, so grant it first;
  // the rejection below is then purely about biomass (30 > 27).
  state = grantAffinity(state, 'mobility', AFFINITY_REQUIREMENT_BY_LEVEL[2]);
  const failBuy = purchaseUpgrade(state, biomass, 'broodSpeed');
  assert.equal(failBuy.purchased, false);
  assert.equal(failBuy.blockedReason, 'biomass');
  assert.equal(failBuy.nextBiomass, 27);
  assert.equal(failBuy.nextState.broodSpeed, 1);

  // Max out broodCap (3 levels); tiers 2 and 3 ask for brood affinity first.
  state = grantAffinity(state, 'brood', AFFINITY_REQUIREMENT_BY_LEVEL[3]);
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
  pyre = grantAffinity(pyre, 'thermal', AFFINITY_REQUIREMENT_BY_LEVEL[3]);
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
  stalker = grantAffinity(stalker, 'mobility', AFFINITY_REQUIREMENT_BY_LEVEL[3]);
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
  matriarch = grantAffinity(matriarch, 'brood', AFFINITY_REQUIREMENT_BY_LEVEL[3]);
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

test('affinity requirements ramp by target level and every upgrade maps to its category lineage', () => {
  assert.deepEqual(AFFINITY_REQUIREMENT_BY_LEVEL, { 1: 0, 2: 10, 3: 24, 4: 40 });
  assert.deepEqual(createInitialAffinity(), { thermal: 0, mobility: 0, brood: 0 });

  // getAffinityRequirement takes the *current* level and answers for the next tier.
  assert.equal(getAffinityRequirement('bodyGrowth', 0), 0);
  assert.equal(getAffinityRequirement('bodyGrowth', 1), 10);
  assert.equal(getAffinityRequirement('bodyGrowth', 2), 24);
  assert.equal(getAffinityRequirement('bodyGrowth', 3), 40);
  assert.equal(getAffinityRequirement('thermalBranch', 2), 24);
  // Nothing is published past level 4, so a maxed upgrade asks for none.
  assert.equal(getAffinityRequirement('bodyGrowth', 4), 0);

  for (const def of EVOLUTION_UPGRADES) {
    const expected =
      def.category === 'Thermal/Offense' ? 'thermal' : def.category === 'Mobility/Stealth' ? 'mobility' : 'brood';
    assert.equal(getUpgradeAffinityPath(def.id), expected, `${def.id} should feed ${expected}`);
  }
  assert.equal(getUpgradeAffinityPath('thermalBranch'), 'thermal');
  assert.equal(getUpgradeAffinityPath('glacierLeap'), 'mobility');
  assert.equal(getUpgradeAffinityPath('broodCap'), 'brood');
});

test('a second upgrade level needs affinity, not just biomass', () => {
  const rich = 10_000;
  let state = createInitialEvolutionState();

  // Level 1 has requirement 0, so biomass alone is enough.
  assert.equal(canPurchaseUpgrade(state, rich, 'bodyGrowth'), true);
  const level1Cost = getUpgradeCost('bodyGrowth', 0);
  const level2Cost = getUpgradeCost('bodyGrowth', 1);
  assert.ok(level1Cost !== null && level2Cost !== null);
  const first = purchaseUpgrade(state, rich, 'bodyGrowth');
  assert.equal(first.purchased, true);
  assert.equal(first.nextState.bodyGrowth, 1);
  assert.equal(first.nextBiomass, rich - level1Cost);
  state = first.nextState;

  // Level 2 asks for 10 thermal affinity: plenty of biomass is refused.
  assert.equal(getAffinityRequirement('bodyGrowth', state.bodyGrowth), 10);
  assert.equal(getUpgradeBlockReason(state, rich, 'bodyGrowth'), 'affinity');
  assert.equal(canPurchaseUpgrade(state, rich, 'bodyGrowth'), false);
  const refused = purchaseUpgrade(state, rich, 'bodyGrowth');
  assert.equal(refused.purchased, false);
  assert.equal(refused.blockedReason, 'affinity');
  assert.equal(refused.nextState, state);
  assert.equal(refused.nextBiomass, rich);
  assert.equal(refused.newlyUnlockedForm, null);
  assert.equal(state.bodyGrowth, 1);

  // Affinity in another lineage does not pay this upgrade's toll.
  const offPath = grantAffinity(state, 'brood', 10);
  assert.equal(getUpgradeBlockReason(offPath, rich, 'bodyGrowth'), 'affinity');
  assert.equal(purchaseUpgrade(offPath, rich, 'bodyGrowth').purchased, false);

  // Reaching the requirement unlocks the same purchase.
  const granted = grantAffinity(state, 'thermal', 10);
  assert.equal(getUpgradeBlockReason(granted, rich, 'bodyGrowth'), null);
  const second = purchaseUpgrade(granted, rich, 'bodyGrowth');
  assert.equal(second.purchased, true);
  assert.equal(second.blockedReason, null);
  assert.equal(second.nextState.bodyGrowth, 2);
  assert.equal(second.nextBiomass, rich - level2Cost);
  // Affinity is a threshold, not a currency: buying does not spend it.
  assert.deepEqual(second.nextState.affinity, { thermal: 10, mobility: 0, brood: 0 });
});

test('level 1 of every upgrade is affordable on biomass alone', () => {
  for (const def of EVOLUTION_UPGRADES) {
    const state = createInitialEvolutionState();
    assert.equal(getAffinityRequirement(def.id, 0), 0, `${def.id} level 1 must not gate on affinity`);
    assert.equal(getUpgradeCost(def.id, 0), def.baseCost);

    const result = purchaseUpgrade(state, def.baseCost, def.id);
    assert.equal(result.purchased, true, `${def.id} level 1 should be buyable with exactly base cost`);
    assert.equal(result.nextBiomass, 0);
    assert.equal(result.nextState[def.id], 1);
  }
});

test('grantAffinity adds to one path only and is pure', () => {
  const base: EvolutionState = {
    ...createInitialEvolutionState(),
    affinity: { thermal: 3, mobility: 2, brood: 1 },
  };
  const next = grantAffinity(base, 'thermal', 7);

  assert.notEqual(next, base);
  assert.notEqual(next.affinity, base.affinity);
  assert.deepEqual(next.affinity, { thermal: 10, mobility: 2, brood: 1 });
  assert.deepEqual(base.affinity, { thermal: 3, mobility: 2, brood: 1 });
  assert.equal(next.thermalBranch, base.thermalBranch);
  assert.equal(next.activeForm, base.activeForm);

  for (const amount of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.equal(grantAffinity(base, 'brood', amount), base, `amount ${amount} must be ignored`);
  }
});

test('taking an apex closes the other branch cores at their final tier', () => {
  const apex = grantAffinity(
    { ...createInitialEvolutionState(), thermalBranch: 3, broodBranch: 2, activeForm: 'pyre_maw' },
    'brood',
    40
  );

  assert.equal(isLineageLocked(apex, 'broodBranch'), true);
  assert.equal(isLineageLocked(apex, 'thermalOverdrive'), false);
  // The committed lineage itself is never locked, and unstarted branches at low tier are not either.
  assert.equal(isLineageLocked(apex, 'thermalBranch'), false);
  assert.equal(isLineageLocked(apex, 'mobilityBranch'), false);
  assert.equal(isLineageLocked(apex, 'spikedCarapace'), false);

  const refused = purchaseUpgrade(apex, 10_000, 'broodBranch');
  assert.equal(refused.purchased, false);
  assert.equal(refused.blockedReason, 'lineage');
  assert.equal(refused.nextState, apex);
  assert.equal(refused.nextBiomass, 10_000);
  assert.equal(refused.newlyUnlockedForm, null);

  // A closed branch can still be improved below its apex tier.
  const lowerTier = grantAffinity(
    { ...createInitialEvolutionState(), thermalBranch: 3, broodBranch: 1, activeForm: 'pyre_maw' },
    'brood',
    10
  );
  assert.equal(isLineageLocked(lowerTier, 'broodBranch'), false);
  const improved = purchaseUpgrade(lowerTier, 10_000, 'broodBranch');
  assert.equal(improved.purchased, true);
  assert.equal(improved.nextState.broodBranch, 2);
  // Tier 2 is not an apex, so no form is unlocked.
  assert.equal(improved.newlyUnlockedForm, null);
  assert.equal(improved.nextState.activeForm, 'pyre_maw');
});

test('canActivateForm allows base plus the committed form only', () => {
  const fresh = createInitialEvolutionState();
  assert.equal(canActivateForm(fresh, 'base'), true);
  assert.equal(canActivateForm(fresh, 'pyre_maw'), false);
  assert.equal(canActivateForm(fresh, 'stalker_arachnid'), false);
  assert.equal(canActivateForm(fresh, 'brood_matriarch'), false);

  const pyreReady = { ...createInitialEvolutionState(), thermalBranch: 3 };
  assert.equal(canActivateForm(pyreReady, 'base'), true);
  assert.equal(canActivateForm(pyreReady, 'pyre_maw'), true);
  assert.equal(canActivateForm(pyreReady, 'stalker_arachnid'), false);
  assert.equal(canActivateForm(pyreReady, 'brood_matriarch'), false);

  const committed: EvolutionState = { ...pyreReady, activeForm: 'pyre_maw', broodBranch: 3 };
  assert.equal(canActivateForm(committed, 'base'), true);
  assert.equal(canActivateForm(committed, 'pyre_maw'), true);
  // Even a fully-grown rival lineage cannot be activated once one is committed.
  assert.equal(canActivateForm(committed, 'brood_matriarch'), false);
  assert.equal(canActivateForm(committed, 'stalker_arachnid'), false);
});

test('a third-tier branch core commits its apex form and reports the unlock plus its stats', () => {
  let state = grantAffinity(createInitialEvolutionState(), 'thermal', AFFINITY_REQUIREMENT_BY_LEVEL[3]);
  let biomass = 10_000;

  for (let tier = 1; tier <= 3; tier++) {
    const result = purchaseUpgrade(state, biomass, 'thermalBranch');
    assert.equal(result.purchased, true);
    assert.equal(result.nextState.thermalBranch, tier);
    state = result.nextState;
    biomass = result.nextBiomass;

    if (tier < 3) {
      assert.equal(result.newlyUnlockedForm, null, `tier ${tier} is not an apex`);
      assert.equal(state.activeForm, 'base');
    } else {
      assert.equal(result.newlyUnlockedForm, 'pyre_maw');
      assert.equal(state.activeForm, 'pyre_maw');
    }
  }
  assert.equal(biomass, 10_000 - (16 + 28 + 40));
  assert.equal(resolveEvolvedForm(state), 'pyre_maw');

  const stats = computeMatriarchStats(state, createDefaultAppearance());
  assert.equal(stats.evolvedForm, 'pyre_maw');
  assert.equal(stats.instantWoodDestruction, true);
  assert.equal(stats.thermalRangeTotal, 385);
  assert.equal(stats.slashDamageBonus, 29);
  assert.equal(purchaseUpgrade(state, biomass, 'thermalBranch').blockedReason, 'maxed');

  // The brood lineage mirrors it, and the brood stats see the apex.
  let brood = grantAffinity(createInitialEvolutionState(), 'brood', AFFINITY_REQUIREMENT_BY_LEVEL[3]);
  biomass = 10_000;
  for (let tier = 1; tier <= 3; tier++) {
    const result = purchaseUpgrade(brood, biomass, 'broodBranch');
    assert.equal(result.purchased, true);
    brood = result.nextState;
    biomass = result.nextBiomass;
    assert.equal(result.newlyUnlockedForm, tier === 3 ? 'brood_matriarch' : null);
  }
  assert.equal(brood.activeForm, 'brood_matriarch');
  const broodStats = computeBroodStats(brood);
  assert.equal(broodStats.doubleDroneEggs, true);
  assert.ok(broodStats.droneDamage >= 40);
});

// ---------------------------------------------------------------------------
// Committed lineage: the nymph choice locks one path for the rest of the run.
// ---------------------------------------------------------------------------

test('a fresh evolution state has no committed lineage yet', () => {
  assert.equal(createInitialEvolutionState().lineage, null);
  // Every branch core ends the run on its own apex before the nymph choice.
  for (const core of ['thermalBranch', 'mobilityBranch', 'broodBranch'] as const) {
    assert.equal(isLineageLocked(createInitialEvolutionState(), core), false);
  }
});

test('commitLineage keeps the first commitment, ignores switches, and never mutates its input', () => {
  const base = createInitialEvolutionState();
  assert.equal(base.lineage, null);

  const thermal = commitLineage(base, 'thermal');
  assert.equal(thermal.lineage, 'thermal');
  assert.notEqual(thermal, base, 'committing must produce a new state');
  assert.equal(base.lineage, null, 'the input state must not be mutated');

  // A later, different path is ignored: the first commitment wins.
  const switched = commitLineage(thermal, 'brood');
  assert.equal(switched.lineage, 'thermal', 'a later switch must be ignored');
  assert.deepEqual(switched, thermal);
  assert.equal(thermal.lineage, 'thermal', 'thermal state must survive the switch attempt');

  // Committing the same path again is a no-op equivalent to the same state.
  const repeated = commitLineage(thermal, 'thermal');
  assert.equal(repeated.lineage, 'thermal');
  assert.deepEqual(repeated, thermal);
  assert.equal(commitLineage(repeated, 'thermal').lineage, 'thermal');

  // All three paths can be committed from a fresh state.
  for (const path of ['thermal', 'mobility', 'brood'] as AffinityPath[]) {
    const committed = commitLineage(base, path);
    assert.equal(committed.lineage, path);
    assert.equal(commitLineage(committed, path).lineage, path);
    assert.equal(commitLineage(committed, 'thermal' === path ? 'brood' : 'thermal').lineage, path);
  }

  // Committing does not disturb the rest of the state.
  const rich: EvolutionState = {
    ...createInitialEvolutionState(),
    broodBranch: 2,
    affinity: { thermal: 5, mobility: 0, brood: 3 },
  };
  const committedRich = commitLineage(rich, 'mobility');
  assert.equal(committedRich.lineage, 'mobility');
  assert.equal(committedRich.broodBranch, 2);
  assert.deepEqual(committedRich.affinity, { thermal: 5, mobility: 0, brood: 3 });
  assert.deepEqual(rich, {
    ...createInitialEvolutionState(),
    broodBranch: 2,
    affinity: { thermal: 5, mobility: 0, brood: 3 },
  });
});

test('isLineageLocked reads the committed lineage, not just the active form', () => {
  // No apex form is active, so the lineage is the only thing that can lock a core.
  const thermalRun: EvolutionState = {
    ...createInitialEvolutionState(),
    lineage: 'thermal',
    thermalBranch: 2,
    broodBranch: 2,
  };
  assert.equal(thermalRun.activeForm, 'base');
  assert.equal(
    isLineageLocked(thermalRun, 'broodBranch'),
    true,
    'a rival core at tier 2 would reach its final level'
  );
  assert.equal(isLineageLocked(thermalRun, 'thermalBranch'), false, 'the committed lineage is never locked');

  // A different commitment reverses which core is closed.
  const broodRun: EvolutionState = {
    ...createInitialEvolutionState(),
    lineage: 'brood',
    thermalBranch: 2,
    broodBranch: 2,
  };
  assert.equal(isLineageLocked(broodRun, 'thermalBranch'), true);
  assert.equal(isLineageLocked(broodRun, 'broodBranch'), false);

  // The committed lineage wins even when the active form points elsewhere.
  const conflicting: EvolutionState = {
    ...createInitialEvolutionState(),
    lineage: 'brood',
    activeForm: 'pyre_maw',
    thermalBranch: 2,
    broodBranch: 2,
  };
  assert.equal(isLineageLocked(conflicting, 'thermalBranch'), true);
  assert.equal(isLineageLocked(conflicting, 'broodBranch'), false);

  // Under-tier rival cores and non-branch upgrades stay open under any commitment.
  const lowRival: EvolutionState = {
    ...createInitialEvolutionState(),
    lineage: 'thermal',
    broodBranch: 1,
  };
  assert.equal(isLineageLocked(lowRival, 'broodBranch'), false);
  assert.equal(isLineageLocked(lowRival, 'spikedCarapace'), false);
  assert.equal(isLineageLocked(lowRival, 'broodCap'), false);
});

test('getUpgradeBlockReason reports lineage at the rival apex tier, and affinity/biomass before it', () => {
  const rich = 10_000;
  const committed: EvolutionState = { ...createInitialEvolutionState(), lineage: 'thermal' };

  // Tier 1 → 2: the wall is still affinity, because the core would not reach its apex.
  const tierOne: EvolutionState = { ...committed, broodBranch: 1 };
  assert.equal(getUpgradeBlockReason(tierOne, rich, 'broodBranch'), 'affinity');

  // With the affinity paid, only biomass stands in the way.
  const affined = grantAffinity(tierOne, 'brood', AFFINITY_REQUIREMENT_BY_LEVEL[2]);
  assert.equal(getUpgradeBlockReason(affined, rich, 'broodBranch'), null);
  assert.equal(getUpgradeBlockReason(affined, 0, 'broodBranch'), 'biomass');
  assert.equal(getUpgradeBlockReason({ ...affined, broodBranch: 0 }, rich, 'broodBranch'), null);

  // Tier 2 → 3: the same rival core is now closed by the committed lineage.
  const finalTier: EvolutionState = { ...affined, broodBranch: 2 };
  assert.equal(getUpgradeBlockReason(finalTier, rich, 'broodBranch'), 'lineage');

  // Lineage outranks the affordability walls: broke and off-path still reads 'lineage'.
  const broke: EvolutionState = { ...createInitialEvolutionState(), lineage: 'thermal', broodBranch: 2 };
  assert.equal(getUpgradeBlockReason(broke, 0, 'broodBranch'), 'lineage');

  // The committed lineage's own branch is not lineage-blocked (here it is merely out of biomass).
  const thermalTierTwo: EvolutionState = { ...committed, thermalBranch: 2 };
  assert.notEqual(getUpgradeBlockReason(thermalTierTwo, rich, 'thermalBranch'), 'lineage');

  // And the reverse pair holds when the brood lineage was committed instead.
  const broodCommitted: EvolutionState = { ...createInitialEvolutionState(), lineage: 'brood', thermalBranch: 2 };
  assert.equal(getUpgradeBlockReason(broodCommitted, rich, 'thermalBranch'), 'lineage');
  assert.notEqual(getUpgradeBlockReason(broodCommitted, rich, 'broodBranch'), 'lineage');
});

// ---------------------------------------------------------------------------
// Monstrous Wings: a forelimb capability, not a stat package.
// ---------------------------------------------------------------------------

test('default appearance uses raptorial forelimbs and grants no monstrous wings', () => {
  const appearance = createDefaultAppearance();
  assert.equal(appearance.limbs.forelimbType, 'raptorial_2finger');

  const stats = computeMatriarchStats(createInitialEvolutionState(), appearance);
  assert.equal(stats.hasMonstrousWings, false);
});

test('sanitizeAppearance round-trips every forelimb type and falls back to raptorial for unknown values', () => {
  const base = JSON.parse(JSON.stringify(createDefaultAppearance())) as CharacterAppearance;

  for (const forelimbType of ['monstrous_wings', 'legacy', 'raptorial_2finger'] as const) {
    const raw = JSON.parse(JSON.stringify(base)) as CharacterAppearance;
    raw.limbs.forelimbType = forelimbType;
    assert.equal(
      sanitizeAppearance(raw).limbs.forelimbType,
      forelimbType,
      `${forelimbType} must survive sanitization`
    );
  }

  // Unknown strings are not trusted; the sanitizer falls back to the default forelimbs.
  const unknownForelimb = JSON.parse(JSON.stringify(base)) as { limbs: { forelimbType: string } };
  unknownForelimb.limbs.forelimbType = 'dragon';
  assert.equal(sanitizeAppearance(unknownForelimb).limbs.forelimbType, 'raptorial_2finger');
});

test('hasMonstrousWings tracks only the forelimb type and no other matriarch stat changes with it', () => {
  const states: EvolutionState[] = [
    createInitialEvolutionState(),
    {
      ...createInitialEvolutionState(),
      bodyGrowth: 2,
      thermalBranch: 3,
      thermalOverdrive: 2,
      spikedCarapace: 1,
      activeForm: 'pyre_maw',
    },
    {
      ...createInitialEvolutionState(),
      bodyGrowth: 1,
      mobilityBranch: 3,
      glacierLeap: 2,
      activeForm: 'stalker_arachnid',
    },
    {
      ...createInitialEvolutionState(),
      broodBranch: 3,
      spikedCarapace: 2,
      activeForm: 'brood_matriarch',
    },
  ];
  const base = createDefaultAppearance();
  const withForelimb = (forelimbType: ForelimbType): CharacterAppearance => ({
    ...base,
    limbs: { ...base.limbs, forelimbType },
  });

  for (const state of states) {
    const wings = computeMatriarchStats(state, withForelimb('monstrous_wings'));
    const legacy = computeMatriarchStats(state, withForelimb('legacy'));
    const raptorial = computeMatriarchStats(state, withForelimb('raptorial_2finger'));
    const label = state.activeForm;

    assert.equal(wings.hasMonstrousWings, true, `${label}: wings report the capability`);
    assert.equal(legacy.hasMonstrousWings, false, `${label}: legacy forelimbs do not`);
    assert.equal(raptorial.hasMonstrousWings, false, `${label}: raptorial forelimbs do not`);

    // Normalising only the flag and deep-comparing the full stat objects proves the wings
    // are a capability, not a stat package: every other field must be identical.
    assert.deepEqual(
      { ...wings, hasMonstrousWings: false },
      legacy,
      `${label}: wings must not change any stat vs legacy`
    );
    assert.deepEqual(
      { ...wings, hasMonstrousWings: false },
      raptorial,
      `${label}: wings must not change any stat vs raptorial`
    );
    assert.deepEqual(legacy, raptorial, `${label}: legacy and raptorial stats must match`);
  }
});


