import { useCallback, useEffect, useRef, useState } from 'react';
import { BestiaryModal } from './components/BestiaryModal';
import { ArchiveModal } from './components/ArchiveModal';
import { EvolutionChoiceModal } from './components/EvolutionChoiceModal';
import { EvolutionModal, EvolutionTab } from './components/EvolutionModal';
import { Prologue } from './components/Prologue';
import { PrologueBreakout } from './components/PrologueBreakout';
import { PROLOGUE_POST_PANELS, PROLOGUE_PRE_PANELS } from './game/story';
import { GameHud } from './components/GameHud';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import {
  BESTIARY_ENTRIES,
  BestiaryEntry,
  BestiaryMap,
  createInitialBestiaryProgress,
} from './game/bestiary';
import { GameEngine } from './game/engine';
import {
  CharacterAppearance,
  createDefaultAppearance,
  createInitialAffinity,
  createInitialEvolutionState,
  EvolutionState,
  EvolutionUpgradeId,
} from './game/evolution';
import { NEST_MAX_FOOD, THIRD_PERSON_ZOOM_DEFAULT } from './game/rules';
import { AcousticCue, EvolvedForm, GamePhase, HudSnapshot, ProjectedFloatText, RunSummary } from './game/types';

const INITIAL_EVOLUTION = createInitialEvolutionState();

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  hp: 100,
  maxHp: 100,
  ghostHp: 100,
  regenPerSec: 0,
  hunger: 100,
  maxHunger: 100,
  thermal: 100,
  maxThermal: 100,
  score: 0,
  bestScore: 0,
  day: 1,
  biomeId: 'canopy',
  biomeName: 'Emerald Canopy',
  weatherKind: 'clear',
  weatherLabel: 'Clear',
  threatLevel: 1,
  hatchlingCount: 0,
  droneCount: 0,
  eggCount: 0,
  maxBrood: 5,
  unlimitedBrood: false,
  biomass: 0,
  wood: 0,
  evolution: INITIAL_EVOLUTION,
  evolvedForm: 'base',
  bestiaryCount: 0,
  bestiaryTotal: BESTIARY_ENTRIES.length,
  kills: 0,
  elapsedSec: 0,
  seed: 482917,
  slashReadyRatio: 1,
  acidSpitReady: true,
  acidSpitCooldownRatio: 1,
  eggReady: true,
  droneEggReady: true,
  eggCooldownRatio: 1,
  isLayingEgg: false,
  leapReady: true,
  leapCooldownRatio: 1,
  roarReady: true,
  roarCooldownRatio: 1,
  alertLevel: 0,
  inNest: false,
  nestBuilt: false,
  nestBuildMode: false,
  nestSuitability: null,
  nestReinforcement: 0,
  inAltar: false,
  inAcid: false,
  larderFood: 0,
  larderMaxFood: NEST_MAX_FOOD,
  nest: null,
  boss: null,
  liveStream: null,
  starving: false,
  muted: false,
  viewMode: 'first',
  thirdPersonZoom: THIRD_PERSON_ZOOM_DEFAULT,
  pointerLocked: false,
  layer: 'surface',
  shelteredNest: false,
  highVantageNest: false,
  nearbySinkholeName: null,
  nearbySinkholeDist: null,
  inTunnel: false,
  echoPulseActive: false,
  altitudeMeters: 0,
  skyZone: 'surface',
  inUpdraft: false,
  inOverhang: false,
  isGliding: false,
  birthingSacEnabled: true,
  sacTransferStage: 'idle',
  sacTransferProgress: 0,
  sacTransferMode: null,
  sacTransferElapsedSec: 0,
  sacTransferDurationSec: 0,
  quests: [],
  questBanner: null,
  questsCompleted: 0,
  questsTotal: 12,
  biomesDiscovered: [],
  biomeTotal: 9,
  affinity: createInitialAffinity(),
  lifeStage: 'egg',
  stageName: 'Egg',
  stageProgress: 0,
  stageNextAt: null,
  stageRatio: 0,
  eggHatchRatio: 0,
  latched: false,
  latchPrompt: null,
  latchKind: null,
  gestationRatio: 0,
  cocoonRatio: 0,
  lifeChoice: null,
  lifeForm: null,
  lineage: null,
  hasWings: false,
  wingFlapReady: false,
  airborne: false,
  nearbyLogId: null,
  nearbyLogTitle: null,
  archiveRead: [],
  archiveTotal: 7,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const unlockTimerRef = useRef<number | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [phase, setPhase] = useState<GamePhase>('title');
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [bestiary, setBestiary] = useState<BestiaryMap>(() => createInitialBestiaryProgress());
  const [bestiaryOpen, setBestiaryOpen] = useState(false);
  const [recentUnlock, setRecentUnlock] = useState<BestiaryEntry | null>(null);

  const [evolution, setEvolution] = useState<EvolutionState>(INITIAL_EVOLUTION);
  const [biomass, setBiomass] = useState(0);
  const [appearance, setAppearance] = useState<CharacterAppearance>(() => createDefaultAppearance());
  const [evolutionOpen, setEvolutionOpen] = useState(false);
  const [evolutionTab, setEvolutionTab] = useState<EvolutionTab>('upgrades');
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveEntryId, setArchiveEntryId] = useState<string | null>(null);
  // The prologue is now a three-step sequence: intro cards, the playable breakout, then the closing cards.
  const [prologueStep, setPrologueStep] = useState<'pre' | 'breakout' | 'post' | null>(null);
  const prologueOpen = prologueStep !== null;
  const [floatingTexts, setFloatingTexts] = useState<ProjectedFloatText[]>([]);
  const [acousticCues, setAcousticCues] = useState<AcousticCue[]>([]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new GameEngine(mount, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onOverlayUpdate: (texts, cues) => {
        setFloatingTexts(texts);
        setAcousticCues(cues);
      },
      onPhaseChange: (nextPhase, runSummary) => {
        setPhase(nextPhase);
        if (runSummary) {
          setSummary(runSummary);
        }
      },
      onBestiaryChange: (nextBestiary) => {
        setBestiary(nextBestiary);
      },
      onBestiaryUnlock: (entry) => {
        setRecentUnlock(entry);
        if (unlockTimerRef.current !== null) {
          window.clearTimeout(unlockTimerRef.current);
        }
        unlockTimerRef.current = window.setTimeout(() => {
          setRecentUnlock(null);
          unlockTimerRef.current = null;
        }, 3600);
      },
      onEvolutionChange: (nextEvo, nextBiomass) => {
        setEvolution(nextEvo);
        setBiomass(nextBiomass);
      },
      onAppearanceChange: (nextApp) => {
        setAppearance(nextApp);
      },
      onArchiveLog: (entryId) => {
        setArchiveEntryId(entryId);
        setArchiveOpen(true);
      },
    });
    engineRef.current = engine;

    // First visit: offer the prologue before the title screen.
    try {
      if (window.localStorage.getItem('xenogorgon_prologue_seen_v1') !== '1') {
        setPrologueStep('pre');
      }
    } catch {
      // ignore
    }

    const params = new URLSearchParams(window.location.search);
    const weatherParam = params.get('weather');
    if (weatherParam === 'acid_rain' || weatherParam === 'dense_fog') {
      engine.setForcedWeather(weatherParam);
    }
    if (params.get('autostart') === '1') {
      engine.startNewGame(false);
    }
    const biomassParam = Number(params.get('biomass'));
    if (Number.isFinite(biomassParam) && biomassParam > 0) {
      engine.grantBiomass(biomassParam);
    }
    // Test shortcuts: ?affinity=N unlocks the gated upgrade levels, ?trials=N marks
    // the first N trials done (N=12 shows the ascension screen immediately).
    const affinityParam = Number(params.get('affinity'));
    if (Number.isFinite(affinityParam) && affinityParam > 0) {
      engine.debugGrantAffinity(affinityParam);
    }
    const trialsParam = Number(params.get('trials'));
    if (Number.isFinite(trialsParam) && trialsParam > 0) {
      engine.debugCompleteTrials(trialsParam);
    }
    // Test shortcut: ?stage=hatchling|juvenile|matriarch skips the egg and the early growth.
    const stageParam = params.get('stage');
    if (
      stageParam === 'facehugger' ||
      stageParam === 'nymph' ||
      stageParam === 'juvenile' ||
      stageParam === 'matriarch'
    ) {
      engine.debugSetStage(stageParam);
    }
    const formParam = params.get('form');
    if (formParam) {
      engine.debugChooseForm(formParam);
    }
    const choiceParam = params.get('choice');
    if (choiceParam) {
      engine.debugOpenChoice(choiceParam);
    }
    if (params.get('wings') === '1') {
      engine.debugSetWings(true);
    }
    const siteParam = params.get('site');
    if (siteParam === '1' || siteParam === 'site') {
      engine.debugTeleportToSite('site');
    } else if (siteParam === 'perimeter') {
      engine.debugTeleportToSite('perimeter');
    }
    if (params.get('prologue') === '1') {
      setPrologueStep('pre');
    }
    if (params.get('boss') === '1') {
      engine.debugSpawnBoss();
    }
    if (params.get('camp') === '1') {
      engine.debugTeleportToCamp();
    }
    if (params.get('ultra') === '1') {
      engine.debugSpawnUltra();
    }
    if (params.get('hurt') === '1') {
      engine.debugHurtPlayer();
    }

    engine.startLoop();

    return () => {
      if (unlockTimerRef.current !== null) {
        window.clearTimeout(unlockTimerRef.current);
      }
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setMinimapCanvas(phase === 'playing' ? minimapRef.current : null);
    }
  }, [phase]);

  useEffect(() => {
    engineRef.current?.setModalFrozen(bestiaryOpen || evolutionOpen || archiveOpen || prologueOpen);
  }, [bestiaryOpen, evolutionOpen, archiveOpen, prologueOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (prologueOpen || archiveOpen) return;
      if (e.code === 'KeyG') {
        e.preventDefault();
        setEvolutionOpen(false);
        setBestiaryOpen((prev) => !prev);
      } else if (e.code === 'Tab' || e.code === 'KeyC') {
        e.preventDefault();
        setBestiaryOpen(false);
        setEvolutionTab((prevTab) => (e.code === 'KeyC' || phase === 'title' ? 'editor' : prevTab));
        setEvolutionOpen((prev) => !prev);
      } else if (e.code === 'Escape' && (bestiaryOpen || evolutionOpen)) {
        e.preventDefault();
        setBestiaryOpen(false);
        setEvolutionOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bestiaryOpen, evolutionOpen, phase, prologueOpen, archiveOpen]);

  const handleStart = useCallback(() => {
    setBestiaryOpen(false);
    setEvolutionOpen(false);
    engineRef.current?.startNewGame(false);
  }, []);

  const handleNewSeedTitle = useCallback(() => {
    engineRef.current?.randomizeSeedOnTitle();
  }, []);

  const handleNewSeedAndStart = useCallback(() => {
    setBestiaryOpen(false);
    setEvolutionOpen(false);
    engineRef.current?.startNewGame(true);
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleContinueAfterVictory = useCallback(() => {
    engineRef.current?.resumeAfterVictory();
  }, []);

  const handleRestart = useCallback(() => {
    setBestiaryOpen(false);
    setEvolutionOpen(false);
    engineRef.current?.startNewGame(false);
  }, []);

  const handleTitle = useCallback(() => {
    setBestiaryOpen(false);
    setEvolutionOpen(false);
    engineRef.current?.returnToTitle();
  }, []);

  const handleOpenBestiary = useCallback(() => {
    setEvolutionOpen(false);
    setBestiaryOpen(true);
  }, []);

  const handleCloseBestiary = useCallback(() => {
    setBestiaryOpen(false);
  }, []);

  const handleOpenEvolution = useCallback((tab: EvolutionTab = 'upgrades') => {
    setBestiaryOpen(false);
    setEvolutionTab(tab);
    setEvolutionOpen(true);
  }, []);

  const handleCloseEvolution = useCallback(() => {
    setEvolutionOpen(false);
  }, []);

  const handleUpgradeEvolution = useCallback((id: EvolutionUpgradeId) => {
    engineRef.current?.purchaseEvolutionUpgrade(id);
  }, []);

  const handleChooseLifeForm = useCallback((id: string) => {
    engineRef.current?.chooseLifeForm(id);
  }, []);

  const handleOpenArchive = useCallback(() => {
    setArchiveEntryId(null);
    setArchiveOpen(true);
  }, []);

  const handleCloseArchive = useCallback(() => {
    setArchiveOpen(false);
    setArchiveEntryId(null);
  }, []);

  const handleOpenPrologue = useCallback(() => {
    setPrologueStep('pre');
  }, []);

  const markPrologueSeen = useCallback(() => {
    try {
      window.localStorage.setItem('xenogorgon_prologue_seen_v1', '1');
    } catch {
      // ignore
    }
  }, []);

  /** Skip, or the closing card's Begin: the prologue is over. */
  const handleClosePrologue = useCallback(() => {
    markPrologueSeen();
    setPrologueStep(null);
  }, [markPrologueSeen]);

  /** The intro cards hand over to the playable breakout; the closing cards end the sequence. */
  const handlePrologueFinished = useCallback(() => {
    if (prologueStep === 'pre') {
      setPrologueStep('breakout');
      return;
    }
    markPrologueSeen();
    setPrologueStep(null);
  }, [prologueStep, markPrologueSeen]);

  /** Breakout done (escaped or skipped): show the closing cards. */
  const handleBreakoutDone = useCallback(() => {
    setPrologueStep('post');
  }, []);

  const handleSelectForm = useCallback((form: EvolvedForm) => {
    engineRef.current?.setActiveEvolvedForm(form);
  }, []);

  const handleChangeAppearance = useCallback((next: CharacterAppearance) => {
    engineRef.current?.setAppearance(next);
  }, []);

  const handleResetAppearance = useCallback(() => {
    engineRef.current?.resetAppearance();
  }, []);

  const handleLayBroodEgg = useCallback(() => {
    engineRef.current?.layBroodEgg();
  }, []);

  const handleLayDroneEgg = useCallback(() => {
    engineRef.current?.layDroneEgg();
  }, []);

  const handleAcidSpit = useCallback(() => {
    engineRef.current?.triggerAcidSpit();
  }, []);

  const handleRoar = useCallback(() => {
    engineRef.current?.triggerRoar();
  }, []);

  const handleLeap = useCallback(() => {
    engineRef.current?.triggerLeap();
  }, []);

  const handleDepositLarder = useCallback(() => {
    engineRef.current?.depositToLarder();
  }, []);

  const handleBuildNest = useCallback(() => {
    engineRef.current?.toggleNestBuildMode();
  }, []);

  const handleReinforceNest = useCallback(() => {
    engineRef.current?.reinforceNest();
  }, []);

  const handleToggleViewMode = useCallback(() => {
    engineRef.current?.toggleViewMode();
  }, []);

  const handleZoomThirdPerson = useCallback((delta: number) => {
    engineRef.current?.adjustThirdPersonZoom(delta);
  }, []);

  const handleResetThirdPersonZoom = useCallback(() => {
    engineRef.current?.resetThirdPersonZoom();
  }, []);

  const handleEnterTunnel = useCallback(() => {
    engineRef.current?.enterNearbyCaveTunnel();
  }, []);

  const anyModalOpen = bestiaryOpen || evolutionOpen;

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#09120e]">
      <div
        ref={mountRef}
        className="w-full h-full cursor-crosshair touch-none"
      />

      {phase === 'title' && !anyModalOpen && (
        <TitleOverlay
          seed={hud.seed}
          bestScore={hud.bestScore}
          archiveRead={hud.archiveRead.length}
          archiveTotal={hud.archiveTotal}
          onStart={handleStart}
          onNewSeed={handleNewSeedTitle}
          onOpenBestiary={handleOpenBestiary}
          onOpenCharacter={() => handleOpenEvolution('editor')}
          onOpenPrologue={handleOpenPrologue}
          onOpenArchive={handleOpenArchive}
        />
      )}

      {phase === 'playing' && (
        <GameHud
          hud={hud}
          floatingTexts={floatingTexts}
          acousticCues={acousticCues}
          minimapRef={minimapRef}
          recentUnlock={recentUnlock}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onRestart={handleRestart}
          onOpenBestiary={handleOpenBestiary}
          onOpenEvolution={() => handleOpenEvolution('upgrades')}
          onToggleViewMode={handleToggleViewMode}
          onZoomThirdPerson={handleZoomThirdPerson}
          onResetThirdPersonZoom={handleResetThirdPersonZoom}
          onAcidSpit={handleAcidSpit}
          onLayBroodEgg={handleLayBroodEgg}
          onLayDroneEgg={handleLayDroneEgg}
          onRoar={handleRoar}
          onLeap={handleLeap}
          onDepositLarder={handleDepositLarder}
          onBuildNest={handleBuildNest}
          onReinforceNest={handleReinforceNest}
          onEnterTunnel={handleEnterTunnel}
        />
      )}

      {(phase === 'paused' || phase === 'gameover' || phase === 'victory') && !anyModalOpen && (
        <StatusModal
          phase={phase}
          seed={hud.seed}
          summary={summary}
          archiveRead={hud.archiveRead}
          onResume={phase === 'victory' ? handleContinueAfterVictory : handleTogglePause}
          onRestart={handleRestart}
          onNewSeed={handleNewSeedAndStart}
          onTitle={handleTitle}
          onOpenBestiary={handleOpenBestiary}
          onOpenEvolution={() => handleOpenEvolution('upgrades')}
        />
      )}

      {bestiaryOpen && (
        <BestiaryModal
          bestiary={bestiary}
          initialKind={recentUnlock?.kind}
          onClose={handleCloseBestiary}
        />
      )}

      {evolutionOpen && (
        <EvolutionModal          evolution={evolution}
          biomass={biomass}
          appearance={appearance}
          initialTab={evolutionTab}
          inActiveRun={phase === 'playing' || phase === 'paused'}
          lifeStage={hud.lifeStage}
          onUpgrade={handleUpgradeEvolution}
          onSelectForm={handleSelectForm}
          onChangeAppearance={handleChangeAppearance}
          onResetAppearance={handleResetAppearance}
          onClose={handleCloseEvolution}
        />
      )}

      <EvolutionChoiceModal lifeChoice={hud.lifeChoice} onChoose={handleChooseLifeForm} />

      <ArchiveModal
        open={archiveOpen}
        read={hud.archiveRead}
        initialEntryId={archiveEntryId}
        onClose={handleCloseArchive}
      />

      {prologueStep === 'pre' && (
        <Prologue
          open
          panels={PROLOGUE_PRE_PANELS}
          finishLabel="Break out"
          onClose={handleClosePrologue}
          onFinished={handlePrologueFinished}
        />
      )}

      {prologueStep === 'breakout' && <PrologueBreakout open onDone={handleBreakoutDone} />}

      {prologueStep === 'post' && (
        <Prologue
          open
          panels={PROLOGUE_POST_PANELS}
          onClose={handleClosePrologue}
          onFinished={handlePrologueFinished}
        />
      )}
    </main>
  );
}
