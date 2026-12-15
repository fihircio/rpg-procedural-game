import React, { useEffect, useRef, useState } from 'react';
import {
  AFFINITY_PATH_LABELS,
  AFFINITY_REQUIREMENT_BY_LEVEL,
  AffinityPath,
  APPEARANCE_PRESETS,
  BroodSacContents,
  CharacterAppearance,
  CharacterFeatures,
  ClawStyle,
  computeBroodStats,
  computeMatriarchStats,
  CrestStyle,
  EggTextureStyle,
  EVOLUTION_UPGRADES,
  EvolutionState,
  EvolutionUpgradeId,
  ForelimbType,
  getAffinityRequirement,
  getEvolvedFormName,
  getUpgradeAffinityPath,
  getUpgradeBlockReason,
  getUpgradeCost,
  HindLegType,
  MawState,
  NonSlipPadTexture,
  resolveEvolvedForm,
} from '../game/evolution';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getLifeStageDef, LifeStage } from '../game/lifecycle';
import {
  buildXenogorgon3DMesh,
  createSharedTextures,
  detectSoftwareWebGL,
  PreviewAnimationMode,
  XenogorgonRig,
} from '../game/models3d';
import { EvolvedForm } from '../game/types';

export type EvolutionTab = 'upgrades' | 'editor';
export type EditorPartSection =
  | 'all'
  | 'face'
  | 'neck'
  | 'midBody'
  | 'torso'
  | 'abdomen'
  | 'tail'
  | 'limbs';

interface EvolutionModalProps {
  evolution: EvolutionState;
  biomass: number;
  appearance: CharacterAppearance;
  initialTab?: EvolutionTab;
  inActiveRun: boolean;
  /** Where the matriarch is in her lifecycle this run; shown on the upgrades tab. */
  lifeStage?: LifeStage;
  onUpgrade: (id: EvolutionUpgradeId) => void;
  onSelectForm: (form: EvolvedForm) => void;
  onChangeAppearance: (next: CharacterAppearance) => void;
  onResetAppearance: () => void;
  onClose: () => void;
}

const PART_SECTIONS: { id: EditorPartSection; label: string }[] = [
  { id: 'all', label: 'All Parts' },
  { id: 'face', label: 'Face & Maw' },
  { id: 'neck', label: 'Neck & Fin' },
  { id: 'midBody', label: 'Mid-Body' },
  { id: 'torso', label: 'Torso' },
  { id: 'abdomen', label: 'Abdomen' },
  { id: 'tail', label: 'Tail' },
  { id: 'limbs', label: 'Limbs' },
];

const PREVIEW_ANIMS: { id: PreviewAnimationMode; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'maw_bloom', label: 'Maw Bloom' },
  { id: 'tail_slam', label: 'Tail Slam' },
  { id: 'egg_lay', label: 'Egg Lay' },
  { id: 'birth', label: 'Giving Birth' },
];

const MAW_STATES: { id: MawState; label: string; amount: number }[] = [
  { id: 'closed', label: 'Closed', amount: 0 },
  { id: 'splayed', label: 'Splayed', amount: 0.48 },
  { id: 'open', label: 'Open', amount: 1.0 },
];

const CREST_OPTIONS: { id: CrestStyle; label: string }[] = [
  { id: 'swept', label: 'Swept' },
  { id: 'crown', label: 'Crown' },
  { id: 'razor', label: 'Razor' },
  { id: 'spire', label: 'Spires' },
];

const CLAW_OPTIONS: { id: ClawStyle; label: string }[] = [
  { id: 'triple', label: 'Talons' },
  { id: 'scythe', label: 'Scythes' },
  { id: 'crusher', label: 'Crushers' },
];

const EGG_CONTENT_OPTIONS: { id: BroodSacContents; label: string }[] = [
  { id: 'empty', label: 'Empty Sac' },
  { id: 'egg_sac', label: 'Egg Sac Visible' },
  { id: 'hatching', label: 'Hatching Active' },
];

const EGG_TEXTURE_OPTIONS: { id: EggTextureStyle; label: string }[] = [
  { id: 'smooth', label: 'Smooth' },
  { id: 'veined', label: 'Veined' },
  { id: 'crystalline', label: 'Crystalline' },
];

const PAD_TEXTURE_OPTIONS: { id: NonSlipPadTexture; label: string }[] = [
  { id: 'ridged', label: 'Ridged' },
  { id: 'hex', label: 'Hex Grip' },
  { id: 'suction', label: 'Suction' },
];

const FEATURE_OPTIONS: { key: keyof CharacterFeatures; label: string }[] = [
  { key: 'dorsalSpines', label: 'Dorsal Spines' },
  { key: 'thermalSac', label: 'Thermal Sac' },
  { key: 'chitinPlates', label: 'Heavy Chitin Plates' },
  { key: 'shoulderPlates', label: 'Shoulder Plates' },
  { key: 'wingFins', label: 'Glider Wing Fins' },
  { key: 'tailBarb', label: 'Bladed Tail Tip' },
  { key: 'mandibles', label: 'Twin Mandibles' },
];

const APEX_FORM_OPTIONS: {
  form: EvolvedForm;
  label: string;
  branchKey: 'thermalBranch' | 'mobilityBranch' | 'broodBranch';
}[] = [
  { form: 'pyre_maw', label: 'Pyre-Maw Ravager', branchKey: 'thermalBranch' },
  { form: 'stalker_arachnid', label: 'Stalker-Arachnid', branchKey: 'mobilityBranch' },
  { form: 'brood_matriarch', label: 'Brood Matriarch', branchKey: 'broodBranch' },
];

const AFFINITY_METERS: { path: AffinityPath; label: string; color: string }[] = [
  { path: 'thermal', label: 'Thermal', color: '#fb923c' },
  { path: 'mobility', label: 'Mobility', color: '#67e8f9' },
  { path: 'brood', label: 'Brood', color: '#a78bfa' },
];

/** Affinity scale shown by the meters — the highest gate (apex tier). */
const AFFINITY_RANGE_MAX = Math.max(...Object.values(AFFINITY_REQUIREMENT_BY_LEVEL));

/** Per-lineage accent used when a card is blocked by affinity. */
const AFFINITY_PATH_COLORS: Record<AffinityPath, string> = {
  thermal: '#fb923c',
  mobility: '#67e8f9',
  brood: '#a78bfa',
};

/** Matches the HUD's lifecycle ramp: pale shell → amber → teal → green → gold. */
const STAGE_LABEL_COLORS: Record<LifeStage, string> = {
  egg: '#f5f3e7',
  facehugger: '#e7cba9',
  cocoon: '#ddd6fe',
  nymph: '#bef264',
  juvenile: '#5eead4',
  matriarch: '#86efac',
  apex: '#fef08a',
};

export const EvolutionModal: React.FC<EvolutionModalProps> = ({
  evolution,
  biomass,
  appearance,
  initialTab = 'upgrades',
  inActiveRun,
  lifeStage = 'matriarch',
  onUpgrade,
  onSelectForm,
  onChangeAppearance,
  onResetAppearance,
  onClose,
}) => {
  const [tab, setTab] = useState<EvolutionTab>(initialTab);
  const [partSection, setPartSection] = useState<EditorPartSection>('all');
  const [previewAnim, setPreviewAnim] = useState<PreviewAnimationMode>('idle');
  const [showRigGuides, setShowRigGuides] = useState<boolean>(true);
  const [camZoom, setCamZoom] = useState<number>(1.0);

  const previewMountRef = useRef<HTMLDivElement | null>(null);
  const previewRigRef = useRef<XenogorgonRig | null>(null);
  const previewSceneRef = useRef<THREE.Scene | null>(null);
  const previewTexRef = useRef<ReturnType<typeof createSharedTextures> | null>(null);
  const orbitYawRef = useRef<number>(0.55);
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const previewAnimRef = useRef<PreviewAnimationMode>(previewAnim);
  const showRigGuidesRef = useRef<boolean>(showRigGuides);
  const camZoomRef = useRef<number>(camZoom);
  const birthPhaseRef = useRef<HTMLSpanElement | null>(null);

  previewAnimRef.current = previewAnim;
  showRigGuidesRef.current = showRigGuides;
  camZoomRef.current = camZoom;

  const broodStats = computeBroodStats(evolution);
  const matStats = computeMatriarchStats(evolution, appearance);
  const activeForm = resolveEvolvedForm(evolution);
  const hasAnyApex =
    evolution.thermalBranch >= 3 ||
    evolution.mobilityBranch >= 3 ||
    evolution.broodBranch >= 3;

  const branchUpgrades = EVOLUTION_UPGRADES.filter((u) => u.isBranchCore);
  const mutationUpgrades = EVOLUTION_UPGRADES.filter((u) => !u.isBranchCore);

  // Lifecycle context: where this run's matriarch is, and whether she is still too young to invest.
  const stageDef = getLifeStageDef(lifeStage);
  const stageLabelColor = STAGE_LABEL_COLORS[lifeStage];
  const earlyStage =
    lifeStage === 'egg' ||
    lifeStage === 'facehugger' ||
    lifeStage === 'cocoon' ||
    lifeStage === 'nymph';

  const tierGates = [2, 3, 4]
    .map((tier) => `${AFFINITY_REQUIREMENT_BY_LEVEL[tier]} at Tier ${tier}`)
    .join(' · ');

  /**
   * Explains why a card cannot be bought right now. Affinity shows the exact
   * lineage requirement with current/needed progress; lineage explains the
   * one-apex-per-run lock. Biomass keeps its existing cost styling.
   */
  const renderUpgradeGate = (id: EvolutionUpgradeId) => {
    const reason = getUpgradeBlockReason(evolution, biomass, id);
    if (reason === 'lineage') {
      return (
        <div
          className="mt-2 rounded-md bg-[#181225] border border-[#a78bfa]/45 px-2.5 py-1.5 text-[11px] leading-snug text-[#d8c9f9]"
          data-testid={`upgrade-gate-${id}`}
        >
          <span className="font-semibold text-[#c4b5fd]">Lineage closed</span> · Another lineage was
          taken this run (one apex per run).
        </div>
      );
    }
    if (reason !== 'affinity') return null;
    const currentLevel = evolution[id];
    const path = getUpgradeAffinityPath(id);
    const requirement = getAffinityRequirement(id, currentLevel);
    const value = evolution.affinity[path];
    const pct = Math.max(0, Math.min(100, (value / Math.max(1, requirement)) * 100));
    const color = AFFINITY_PATH_COLORS[path];
    return (
      <div
        className="mt-2 rounded-md bg-[#0b1712] border px-2.5 py-1.5"
        style={{ borderColor: `${color}66` }}
        data-testid={`upgrade-gate-${id}`}
      >
        <div className="flex items-center justify-between gap-2 text-[11px] leading-snug">
          <span style={{ color }} className="font-semibold">
            Needs {requirement} {AFFINITY_PATH_LABELS[path]} affinity
          </span>
          <span className="font-mono-tabular text-[#8bb59b] shrink-0">
            {value}/{requirement}
          </span>
        </div>
        <div className="mt-1 h-1 w-full rounded-sm bg-[#16271f] border border-[#2a4537] overflow-hidden">
          <div className="h-full" style={{ width: `${pct}%`, backgroundColor: color }} />
        </div>
      </div>
    );
  };

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Initialize dedicated 3D Three.js specimen preview renderer
  useEffect(() => {
    const mount = previewMountRef.current;
    if (!mount) return;

    const probe = document.createElement('canvas');
    const isSw = detectSoftwareWebGL(probe.getContext('webgl2') || probe.getContext('webgl'));
    const renderer = new THREE.WebGLRenderer({ antialias: !isSw, alpha: false });
    renderer.setPixelRatio(isSw ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(272, 272, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSw;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.borderRadius = '0.375rem';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#09140f');
    previewSceneRef.current = scene;

    let envTex: THREE.Texture | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      envTex = pmrem.fromScene(room, 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = 0.55;
      room.dispose();
      pmrem.dispose();
    } catch {
      // ignore if PMREM unavailable
    }

    const hemi = new THREE.HemisphereLight('#94d2bd', '#111d17', 0.72);
    const keyLight = new THREE.DirectionalLight('#ffeed2', 2.0);
    keyLight.position.set(3.2, 4.8, 3.8);
    keyLight.castShadow = !isSw;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    const d = 2.8;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;

    const rimLight = new THREE.DirectionalLight('#6ab8cf', 1.15);
    rimLight.position.set(-3.4, 2.5, -3.2);

    const fillLight = new THREE.DirectionalLight('#8da898', 0.55);
    fillLight.position.set(1.2, -1.5, -2.5);

    scene.add(hemi, keyLight, rimLight, fillLight);

    const textures = createSharedTextures(renderer.capabilities.getMaxAnisotropy());
    previewTexRef.current = textures;

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 1.88, 0.14, 32),
      new THREE.MeshStandardMaterial({
        color: '#182420',
        bumpMap: textures.rockBump,
        bumpScale: 0.03,
        roughnessMap: textures.rockRough,
        roughness: 0.9,
        metalness: 0.05,
      })
    );
    pedestal.position.y = -0.07;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 45);
    const baseCam = new THREE.Vector3(3.35, 1.85, 3.35);
    camera.position.copy(baseCam);
    camera.lookAt(-0.15, 0.72, 0);

    let stopped = false;
    let timerId: number | null = null;
    let rafId: number | null = null;
    const startMs = performance.now();
    let lastMs = startMs;

    const frame = () => {
      if (stopped) return;
      const nowMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      const elapsed = (nowMs - startMs) / 1000;
      if (!dragRef.current.active) {
        orbitYawRef.current += 0.011;
      }

      const zScale = 1 / Math.max(0.65, Math.min(1.6, camZoomRef.current));
      camera.position.set(baseCam.x * zScale, baseCam.y * zScale, baseCam.z * zScale);
      camera.lookAt(-0.15, 0.72, 0);

      const rig = previewRigRef.current;
      if (rig) {
        rig.root.rotation.y = orbitYawRef.current;
        rig.animate({
          time: elapsed,
          dt,
          gaitPhase: elapsed * 3.0,
          tailPhase: elapsed * 2.5,
          speedRatio: 0.35,
          slashTimer: 0,
          slashDir: 1,
          isBreathing: false,
          hitFlash: 0,
          headingAngle: -orbitYawRef.current,
          treadmillMode: true,
          previewAnim: previewAnimRef.current,
          showRigGuides: showRigGuidesRef.current,
        });
        if (previewAnimRef.current === 'birth' && birthPhaseRef.current) {
          const sec = elapsed % 15.0;
          const stageLabel =
            sec < 6.0
              ? 'Canal Transfer (Sac 1 → Sac 2)'
              : sec < 12.0
                ? 'Birthing Sac 2 · Gestation'
                : sec < 14.1
                  ? 'Crowning Live Newborn Egg'
                  : 'Egg Dropped & Hatching';
          birthPhaseRef.current.textContent = `${sec.toFixed(1)}s / 15.0s · ${stageLabel}`;
        }
      }
      renderer.render(scene, camera);

      if (isSw) {
        timerId = window.setTimeout(() => {
          rafId = requestAnimationFrame(frame);
        }, 70);
      } else {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      stopped = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (previewRigRef.current) {
        scene.remove(previewRigRef.current.root);
        previewRigRef.current.dispose();
        previewRigRef.current = null;
      }
      pedestal.geometry.dispose();
      (pedestal.material as THREE.Material).dispose();
      textures.dispose();
      previewTexRef.current = null;
      previewSceneRef.current = null;
      envTex?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild live 3D Xenogorgon mesh immediately whenever sliders, toggles, or evolution change
  useEffect(() => {
    const scene = previewSceneRef.current;
    const textures = previewTexRef.current;
    if (!scene || !textures) return;
    if (previewRigRef.current) {
      scene.remove(previewRigRef.current.root);
      previewRigRef.current.dispose();
    }
    const rig = buildXenogorgon3DMesh(appearance, evolution, textures);
    rig.root.scale.multiplyScalar(0.8);
    scene.add(rig.root);
    previewRigRef.current = rig;
  }, [evolution, appearance]);

  const toggleFeature = (key: keyof CharacterFeatures) => {
    onChangeAppearance({
      ...appearance,
      features: {
        ...appearance.features,
        [key]: !appearance.features[key],
      },
    });
  };

  const updateFace = (patch: Partial<CharacterAppearance['face']>) =>
    onChangeAppearance({ ...appearance, face: { ...appearance.face, ...patch } });

  const updateMidBody = (patch: Partial<CharacterAppearance['midBody']>) =>
    onChangeAppearance({ ...appearance, midBody: { ...appearance.midBody, ...patch } });

  const updateTorso = (patch: Partial<CharacterAppearance['torso']>) =>
    onChangeAppearance({ ...appearance, torso: { ...appearance.torso, ...patch } });

  const updateAbdomen = (patch: Partial<CharacterAppearance['abdomen']>) =>
    onChangeAppearance({ ...appearance, abdomen: { ...appearance.abdomen, ...patch } });

  const updateTail = (patch: Partial<CharacterAppearance['tail']>) =>
    onChangeAppearance({ ...appearance, tail: { ...appearance.tail, ...patch } });

  const updateLimbs = (patch: Partial<CharacterAppearance['limbs']>) =>
    onChangeAppearance({ ...appearance, limbs: { ...appearance.limbs, ...patch } });

  const showSection = (sec: Exclude<EditorPartSection, 'all'>) =>
    partSection === 'all' || partSection === sec;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 md:p-6 bg-[#040a07]/85"
      role="dialog"
      aria-modal="true"
      aria-labelledby="evolution-heading"
    >
      <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-xl bg-[#0c1813] border border-[#86efac]/25 p-5 md:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#223e30]">
          <div>
            <h2
              id="evolution-heading"
              className="font-display text-2xl md:text-3xl font-extrabold text-[#f0fdf4] tracking-tight"
            >
              Evolution & Morphology
            </h2>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#8bb59b] font-mono-tabular mt-0.5">
              <span className="text-[#a3e635] font-semibold" data-testid="evolution-biomass">
                Biomass {biomass}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#67e8f9]" data-testid="evolution-active-form">
                {getEvolvedFormName(activeForm)}
              </span>
              {tab === 'upgrades' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    data-testid="evolution-life-stage"
                    className="font-semibold"
                    style={{ color: stageLabelColor }}
                    title={stageDef.blurb}
                  >
                    Stage {stageDef.name}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>Drone {broodStats.droneDamage} Dmg</span>
              <span aria-hidden="true">·</span>
              <span>Press Tab, C, or Esc to Close</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-1 p-1 rounded-lg bg-[#09120e] border border-[#223e30]"
              role="tablist"
              aria-label="Evolution sections"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'upgrades'}
                onClick={() => setTab('upgrades')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'upgrades'
                    ? 'bg-[#163126] text-[#f0fdf4]'
                    : 'text-[#8bb59b] hover:text-[#e2f5ea]'
                }`}
              >
                3-Branch Evolution
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'editor'}
                onClick={() => setTab('editor')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'editor'
                    ? 'bg-[#163126] text-[#f0fdf4]'
                    : 'text-[#8bb59b] hover:text-[#e2f5ea]'
                }`}
              >
                Character Editor
              </button>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onClose();
              }}
              className="px-4 py-2 rounded-lg bg-[#142920] hover:bg-[#1d3a2d] text-[#e2f5ea] border border-[#2d5742] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>

        {/* Early-lifecycle note: the egg and hatchling cannot make use of most upgrades yet */}
        {tab === 'upgrades' && earlyStage && (
          <div
            data-testid="evolution-stage-note"
            className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-[#10221a] border border-[#2b4f3d] px-3.5 py-2 text-[11px] leading-snug text-[#b5d6c2]"
          >
            <span className="font-semibold" style={{ color: stageLabelColor }}>
              {stageDef.name}
            </span>
            <span className="text-[#4b755c]" aria-hidden="true">
              ·
            </span>
            <span>
              Upgrades are best bought from Juvenile onward &mdash; affinity is gated by her life
              stage anyway.
            </span>
          </div>
        )}

        {/* 2-Column Body: Live Creature Preview & Kinematics Controls (Left) + Content (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-[296px_1fr] gap-6 pt-5 items-start">
          {/* Left Column: Live 3D Specimen Viewport */}
          <div className="rounded-lg bg-[#09140f] border border-[#223e30] p-4 flex flex-col gap-3 lg:sticky lg:top-0">
            <div
              ref={previewMountRef}
              onPointerDown={(e) => {
                dragRef.current = { active: true, lastX: e.clientX };
              }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                const dx = e.clientX - dragRef.current.lastX;
                dragRef.current.lastX = e.clientX;
                orbitYawRef.current += dx * 0.015;
              }}
              onPointerUp={() => {
                dragRef.current.active = false;
              }}
              onPointerLeave={() => {
                dragRef.current.active = false;
              }}
              onWheel={(e) => {
                e.preventDefault();
                setCamZoom((prev) => Math.max(0.65, Math.min(1.6, Number((prev - e.deltaY * 0.001).toFixed(2)))));
              }}
              className="w-full aspect-square rounded-md overflow-hidden cursor-grab active:cursor-grabbing border border-[#1d3529]"
              aria-label="Live 3D character specimen preview (drag to rotate, scroll to zoom)"
              title="Drag to rotate · Scroll to zoom"
            />

            {/* Preview Kinematics & Blue IK Rig Controls */}
            <div className="flex flex-col gap-2 pt-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#8bb59b]">
                <span>Preview Kinematics</span>
                <button
                  type="button"
                  data-testid="toggle-ik-rig"
                  aria-pressed={showRigGuides}
                  onClick={() => setShowRigGuides((v) => !v)}
                  className={`px-2 py-0.5 rounded border text-[11px] font-semibold transition-colors cursor-pointer ${
                    showRigGuides
                      ? 'bg-[#0d2d3d] border-[#38bdf8] text-[#bae6fd]'
                      : 'bg-[#0e1f17] border-[#223e30] text-[#7ca68e]'
                  }`}
                >
                  {showRigGuides ? 'Blue IK Rig: ON' : 'Blue IK Rig: OFF'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {PREVIEW_ANIMS.map((anim) => (
                  <button
                    key={anim.id}
                    type="button"
                    data-testid={`preview-anim-${anim.id}`}
                    onClick={() => setPreviewAnim(anim.id)}
                    className={`px-2 py-1.5 rounded text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      previewAnim === anim.id
                        ? 'bg-[#153126] border-[#67e8f9] text-[#f0fdf4]'
                        : 'bg-[#0e1f18] border-[#203c2e] text-[#8bb59b] hover:text-[#e2f5ea]'
                    }`}
                  >
                    {anim.label}
                  </button>
                ))}
              </div>
              {previewAnim === 'birth' && (
                <div className="text-[10px] leading-snug text-[#7fe3ff] bg-[#0d2229] border border-[#1f4d5c] rounded px-2 py-1 flex flex-col gap-0.5">
                  <span ref={birthPhaseRef} className="font-mono-tabular font-semibold text-[#bae6fd]">
                    0.0s / 15.0s &middot; Canal Transfer (Sac 1 &rarr; Sac 2)
                  </span>
                  <span className="text-[#7ca68e]">
                    0&ndash;6s Canal &rarr; 6&ndash;12s Birth Sac &rarr; 12&ndash;15s Newborn Egg &amp; Hatch
                  </span>
                </div>
              )}
              <label className="flex items-center justify-between gap-2 text-[11px] text-[#7ca68e] pt-1">
                <span>Camera Zoom</span>
                <input
                  type="range"
                  min={0.65}
                  max={1.6}
                  step={0.05}
                  value={camZoom}
                  onChange={(e) => setCamZoom(parseFloat(e.target.value))}
                  className="w-32 accent-[#38bdf8] cursor-pointer"
                />
              </label>
            </div>

            <div className="space-y-1.5 text-xs font-mono-tabular text-[#a6cab4] pt-2 border-t border-[#1e372b]">
              <div className="flex justify-between">
                <span className="text-[#7ca68e]">Active Form</span>
                <span className="text-[#f0fdf4]">{getEvolvedFormName(activeForm)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7ca68e]">Brood / Drone</span>
                <span>{broodStats.dps} DPS / {broodStats.droneDamage} Dmg</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7ca68e]">Max Swarm</span>
                <span>{broodStats.maxBrood} Allies</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7ca68e]">Claw / Thermal</span>
                <span>{matStats.slashRangeTotal} / {matStats.thermalRangeTotal} px</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7ca68e]">Move Noise</span>
                <span>{matStats.silentMovement ? 'Silent' : `${Math.round(matStats.noiseMultiplier * 100)}%`}</span>
              </div>
            </div>
          </div>

          {/* Right Column */}
          {tab === 'upgrades' ? (
            <div className="flex flex-col gap-5">
              {/* Lineage affinity totals: the currency that gates each upgrade tier */}
              <div
                className="rounded-lg bg-[#0f1f18] border border-[#223e30] px-4 py-3"
                data-testid="evolution-affinity"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#8bb59b]">
                    Lineage Affinity
                  </span>
                  <span className="text-[11px] font-mono-tabular text-[#7ca68e]">
                    Gates: {tierGates}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {AFFINITY_METERS.map((meter) => {
                    const value = evolution.affinity[meter.path];
                    const pct = Math.max(
                      0,
                      Math.min(100, (value / Math.max(1, AFFINITY_RANGE_MAX)) * 100)
                    );
                    return (
                      <div key={meter.path} data-testid={`evolution-affinity-${meter.path}`}>
                        <div className="flex items-baseline justify-between text-[11px] font-mono-tabular">
                          <span style={{ color: meter.color }} className="font-semibold">
                            {meter.label}
                          </span>
                          <span className="text-[#e2f5ea]">{value}</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full rounded-sm bg-[#16271f] border border-[#2a4537] overflow-hidden">
                          <div
                            className="h-full"
                            style={{ width: `${pct}%`, backgroundColor: meter.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#7ca68e] leading-snug mt-2">
                  Hitting, leaping and laying eggs earn affinity this run — each branch unlocks
                  upgrade tiers in its own lineage.
                </p>
              </div>

              {!inActiveRun && (
                <div className="rounded-lg bg-[#10221a] border border-[#2b4f3d] px-4 py-3 text-xs text-[#b5d6c2]">
                  Start a hunt to forage berries, shatter crates, and defeat fauna for Biomass to unlock Tier 3 Apex Evolutions.
                </div>
              )}

              {hasAnyApex && (
                <div className="rounded-lg bg-[#10221a] border border-[#67e8f9]/35 p-3.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#67e8f9] mb-2">
                    Unlocked Apex Forms
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {APEX_FORM_OPTIONS.map((opt) => {
                      const unlocked = evolution[opt.branchKey] >= 3;
                      const isActive = activeForm === opt.form;
                      return (
                        <button
                          key={opt.form}
                          type="button"
                          disabled={!unlocked}
                          data-testid={`select-form-${opt.form}`}
                          onClick={() => onSelectForm(opt.form)}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap ${
                            !unlocked
                              ? 'bg-[#0b1712] border-[#1f362a] text-[#537462] cursor-not-allowed'
                              : isActive
                                ? 'bg-[#17362b] border-[#fde047] text-[#f0fdf4] cursor-pointer'
                                : 'bg-[#0e2019] hover:bg-[#152e24] border-[#2d5742] text-[#d2e7da] cursor-pointer'
                          }`}
                        >
                          {opt.label}
                          {isActive ? ' (Active)' : !unlocked ? ' (Tier 3)' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#8bb59b] mb-2.5">
                  3-Branch Apex Lineages
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {branchUpgrades.map((def) => {
                    const level = evolution[def.id];
                    const cost = getUpgradeCost(def.id, level);
                    const isMaxed = cost === null;
                    const blockReason = getUpgradeBlockReason(evolution, biomass, def.id);
                    const purchasable = inActiveRun && blockReason === null;

                    return (
                      <div
                        key={def.id}
                        className="rounded-lg bg-[#10241c] border border-[#2d5742] p-3.5 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#67e8f9]">
                            {def.category}
                          </div>
                          <h3 className="font-display text-sm font-bold text-[#f0fdf4] mt-0.5">
                            {def.name}
                          </h3>
                          <div className="flex items-center gap-1.5 mt-2">
                            {[1, 2, 3].map((pip) => (
                              <span
                                key={pip}
                                className={`h-1.5 flex-1 rounded-sm ${
                                  level >= pip ? 'bg-[#22d3ee]' : 'bg-[#1c382b]'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-[#a3e635] mt-1.5">
                            {def.formatStat(level)}
                          </div>
                          <p className="text-xs text-[#b5d6c2] leading-relaxed mt-1.5">
                            {def.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1e372b]">
                          <span className="font-mono-tabular text-[11px] text-[#a3e635]">
                            {isMaxed ? 'Apex Ready' : `${cost} Bio`}
                          </span>
                          <button
                            type="button"
                            disabled={!purchasable}
                            data-testid={`evolve-${def.id}`}
                            onClick={() => onUpgrade(def.id)}
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                              isMaxed
                                ? 'bg-[#142920] text-[#6d917c] cursor-default'
                                : purchasable
                                  ? 'bg-[#22d3ee] hover:bg-[#67e8f9] text-[#051519] cursor-pointer'
                                  : 'bg-[#13251d] text-[#628471] cursor-not-allowed'
                            }`}
                          >
                            {isMaxed
                              ? 'Tier 3'
                              : blockReason === 'affinity' || blockReason === 'lineage'
                                ? 'Locked'
                                : 'Evolve'}
                          </button>
                        </div>
                        {renderUpgradeGate(def.id)}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#8bb59b] mb-2.5">
                  Tactical Mutations
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {mutationUpgrades.map((def) => {
                    const level = evolution[def.id];
                    const cost = getUpgradeCost(def.id, level);
                    const isMaxed = cost === null;
                    const blockReason = getUpgradeBlockReason(evolution, biomass, def.id);
                    const purchasable = inActiveRun && blockReason === null;

                    return (
                      <div
                        key={def.id}
                        className="rounded-lg bg-[#0f1f18] border border-[#223e30] p-4 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="font-display text-base font-bold text-[#f0fdf4]">
                              {def.name}
                            </h3>
                            <span className="font-mono-tabular text-xs text-[#67e8f9] shrink-0">
                              Tier {level}/{def.maxLevel}
                            </span>
                          </div>
                          <div className="text-xs text-[#7ca68e] mt-0.5">
                            {def.category} · {def.formatStat(level)}
                          </div>
                          <p className="text-xs text-[#b5d6c2] leading-relaxed mt-2">
                            {def.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1e372b]">
                          <span className="font-mono-tabular text-xs text-[#a3e635]">
                            {isMaxed ? 'Fully Evolved' : `Cost ${cost} Biomass`}
                          </span>
                          <button
                            type="button"
                            disabled={!purchasable}
                            data-testid={`evolve-${def.id}`}
                            onClick={() => onUpgrade(def.id)}
                            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                              isMaxed
                                ? 'bg-[#142920] text-[#6d917c] cursor-default'
                                : purchasable
                                  ? 'bg-[#22d3ee] hover:bg-[#67e8f9] text-[#051519] cursor-pointer'
                                  : 'bg-[#13251d] text-[#628471] cursor-not-allowed'
                            }`}
                          >
                            {isMaxed
                              ? 'Maxed'
                              : blockReason === 'affinity' || blockReason === 'lineage'
                                ? 'Locked'
                                : 'Evolve'}
                          </button>
                        </div>
                        {renderUpgradeGate(def.id)}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {/* Hierarchical Anatomical Section Navigation */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#1d3529]">
                <div className="flex flex-wrap gap-1.5" role="navigation" aria-label="Anatomical sections">
                  {PART_SECTIONS.map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      data-testid={`section-tab-${sec.id}`}
                      onClick={() => setPartSection(sec.id)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                        partSection === sec.id
                          ? 'bg-[#17362b] border-[#67e8f9] text-[#f0fdf4]'
                          : 'bg-[#0e1f17] border-[#203c2e] text-[#8bb59b] hover:text-[#e2f5ea]'
                      }`}
                    >
                      {sec.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onResetAppearance}
                  className="text-xs font-semibold text-[#8bb59b] hover:text-[#f0fdf4] transition-colors cursor-pointer"
                >
                  Reset Default
                </button>
              </div>

              {/* 1. FACE & HEAD SECTION */}
              {showSection('face') && (
                <section className="rounded-lg bg-[#0f1f18] border border-[#223e30] p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#67e8f9]">
                      1. Face & Demogorgon Maw
                    </h3>
                    <span className="text-[11px] font-mono-tabular text-[#8bb59b]">
                      5-Petal Radial Symmetry
                    </span>
                  </div>

                  {/* Maw Morph Target Presets + Continuous Splay */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div>
                      <div className="text-xs font-semibold text-[#d2e7da] mb-1.5">Maw Morph Target</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {MAW_STATES.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            data-testid={`maw-state-${m.id}`}
                            onClick={() =>
                              updateFace({ mawState: m.id, mawOpenAmount: m.amount })
                            }
                            className={`px-2.5 py-1.5 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                              appearance.face.mawState === m.id
                                ? 'bg-[#163428] border-[#67e8f9] text-[#f0fdf4]'
                                : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b] hover:text-[#e2f5ea]'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Maw Splay Aperture</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {Math.round(appearance.face.mawOpenAmount * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={appearance.face.mawOpenAmount}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          const state: MawState =
                            val <= 0.18 ? 'closed' : val >= 0.78 ? 'open' : 'splayed';
                          updateFace({ mawOpenAmount: val, mawState: state });
                        }}
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Crest Style, Scale & Feathering */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <div className="text-xs font-semibold text-[#d2e7da] mb-1.5">Crest Morphology</div>
                      <div className="grid grid-cols-2 gap-1">
                        {CREST_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeAppearance({ ...appearance, crestStyle: opt.id })}
                            className={`px-2 py-1.5 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                              appearance.crestStyle === opt.id
                                ? 'bg-[#163428] border-[#67e8f9] text-[#f0fdf4]'
                                : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b] hover:text-[#e2f5ea]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Crest Spine Scale</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.face.crestScale.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={1.8}
                        step={0.05}
                        value={appearance.face.crestScale}
                        onChange={(e) => updateFace({ crestScale: parseFloat(e.target.value) })}
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Crest Feathering</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {Math.round(appearance.face.crestFeathering * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={appearance.face.crestFeathering}
                        onChange={(e) => updateFace({ crestFeathering: parseFloat(e.target.value) })}
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Sensing Eye Controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-[#1b3327]">
                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Sensing Eye Size</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.face.eyeSize.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={2.0}
                        step={0.05}
                        value={appearance.face.eyeSize}
                        onChange={(e) => updateFace({ eyeSize: parseFloat(e.target.value) })}
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Orbital Eye Depth</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {Math.round(appearance.face.eyeDepth * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={appearance.face.eyeDepth}
                        onChange={(e) => updateFace({ eyeDepth: parseFloat(e.target.value) })}
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-2 rounded bg-[#0b1712] border border-[#203c2e] px-3 py-1.5 text-xs text-[#d2e7da] cursor-pointer">
                      <span>Pupil Color</span>
                      <input
                        type="color"
                        value={appearance.face.pupilColor}
                        onChange={(e) => updateFace({ pupilColor: e.target.value })}
                        className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                  </div>
                </section>
              )}

              {/* 2. EXTENDED NECK & FIN SECTION */}
              {showSection('neck') && (
                <section className="rounded-lg bg-[#0f1f18] border border-[#223e30] p-4 space-y-3.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#67e8f9]">
                    2. Extended Neck Frills & Pigments
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Neck Fin Scale</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.face.finScale.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={1.8}
                        step={0.05}
                        value={appearance.face.finScale}
                        onChange={(e) => updateFace({ finScale: parseFloat(e.target.value) })}
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-2">
                      <label className="flex-1 block">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-semibold text-[#d2e7da]">Fin Deployment Angle</span>
                          <span className="font-mono-tabular text-[#67e8f9]">
                            {Math.round(appearance.face.finAngle * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={appearance.face.finAngle}
                          onChange={(e) => updateFace({ finAngle: parseFloat(e.target.value) })}
                          className="w-full accent-[#22d3ee] cursor-pointer"
                        />
                      </label>

                      <button
                        type="button"
                        data-testid="toggle-long-neck"
                        aria-pressed={appearance.face.longNeck}
                        onClick={() => updateFace({ longNeck: !appearance.face.longNeck })}
                        className={`px-3 py-1.5 rounded text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          appearance.face.longNeck
                            ? 'bg-[#123730] border-[#5eead4] text-[#99f6e4]'
                            : 'bg-[#0b1712] border-[#203c2e] text-[#9ec2ad]'
                        }`}
                      >
                        Longer Neck: {appearance.face.longNeck ? 'On' : 'Off'}
                      </button>
                    </div>

                    <button
                      type="button"
                      data-testid="toggle-head-crown"
                      aria-pressed={appearance.face.headCrown}
                      onClick={() => updateFace({ headCrown: !appearance.face.headCrown })}
                      className={`flex items-center justify-between gap-2 rounded border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        appearance.face.headCrown
                          ? 'bg-[#2a2210] border-[#facc15] text-[#fef08a]'
                          : 'bg-[#0b1712] border-[#203c2e] text-[#d2e7da]'
                      }`}
                    >
                      <span>Head Crown</span>
                      <span className="font-mono-tabular">
                        {appearance.face.headCrown ? 'Active' : 'Off'}
                      </span>
                    </button>

                    <label className="flex items-center justify-between gap-2 rounded bg-[#0b1712] border border-[#203c2e] px-3 py-1.5 text-xs text-[#d2e7da] cursor-pointer">
                      <span>Fin Membrane</span>
                      <input
                        type="color"
                        value={appearance.face.finColor}
                        onChange={(e) => updateFace({ finColor: e.target.value })}
                        className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Pigment Presets & Colors */}
                  <div className="pt-2 border-t border-[#1b3327] space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {APPEARANCE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onChangeAppearance({
                              ...appearance,
                              carapaceColor: preset.carapaceColor,
                              accentColor: preset.accentColor,
                              glowColor: preset.glowColor,
                            })
                          }
                          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0b1712] hover:bg-[#152e23] border border-[#223e30] text-xs text-[#d2e7da] cursor-pointer transition-colors whitespace-nowrap"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-sm border border-black/40 shrink-0"
                            style={{ backgroundColor: preset.accentColor }}
                            aria-hidden="true"
                          />
                          {preset.name}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <label className="flex items-center justify-between gap-2 rounded bg-[#0b1712] border border-[#223e30] px-2.5 py-1.5 text-xs text-[#d2e7da] cursor-pointer">
                        <span>Carapace</span>
                        <input
                          type="color"
                          value={appearance.carapaceColor}
                          onChange={(e) =>
                            onChangeAppearance({ ...appearance, carapaceColor: e.target.value })
                          }
                          className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 rounded bg-[#0b1712] border border-[#223e30] px-2.5 py-1.5 text-xs text-[#d2e7da] cursor-pointer">
                        <span>Crest</span>
                        <input
                          type="color"
                          value={appearance.accentColor}
                          onChange={(e) =>
                            onChangeAppearance({ ...appearance, accentColor: e.target.value })
                          }
                          className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 rounded bg-[#0b1712] border border-[#223e30] px-2.5 py-1.5 text-xs text-[#d2e7da] cursor-pointer">
                        <span>Thermal Glow</span>
                        <input
                          type="color"
                          value={appearance.glowColor}
                          onChange={(e) =>
                            onChangeAppearance({ ...appearance, glowColor: e.target.value })
                          }
                          className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                </section>
              )}

              {/* 3. ADDED MID-BODY (NEW SEGMENT) & SHORT ARMS */}
              {showSection('midBody') && (
                <section className="rounded-lg bg-[#0f1f18] border border-[#223e30] p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#67e8f9]">
                      3. Added Mid-Body & Short Arms
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="toggle-midbody"
                        aria-pressed={appearance.midBody.enabled}
                        onClick={() => updateMidBody({ enabled: !appearance.midBody.enabled })}
                        className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                          appearance.midBody.enabled
                            ? 'bg-[#163428] border-[#a3e635]/70 text-[#f0fdf4]'
                            : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b]'
                        }`}
                      >
                        {appearance.midBody.enabled ? '✓ Mid-Body Segment' : 'Mid-Body Off'}
                      </button>
                      <button
                        type="button"
                        data-testid="toggle-short-arms"
                        aria-pressed={appearance.midBody.shortArmsEnabled}
                        onClick={() =>
                          updateMidBody({ shortArmsEnabled: !appearance.midBody.shortArmsEnabled })
                        }
                        className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                          appearance.midBody.shortArmsEnabled
                            ? 'bg-[#163428] border-[#a3e635]/70 text-[#f0fdf4]'
                            : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b]'
                        }`}
                      >
                        {appearance.midBody.shortArmsEnabled ? '✓ Short Arms' : 'Short Arms Off'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Segment Length</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.midBody.segmentLength.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.6}
                        max={1.6}
                        step={0.05}
                        value={appearance.midBody.segmentLength}
                        onChange={(e) =>
                          updateMidBody({ segmentLength: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Short Arm Length</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.midBody.shortArmLength.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={1.6}
                        step={0.05}
                        value={appearance.midBody.shortArmLength}
                        onChange={(e) =>
                          updateMidBody({ shortArmLength: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Hand Scale</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.midBody.shortArmHandScale.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.6}
                        max={1.7}
                        step={0.05}
                        value={appearance.midBody.shortArmHandScale}
                        onChange={(e) =>
                          updateMidBody({ shortArmHandScale: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Claw Sharpness</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.midBody.shortArmClawSharpness.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.3}
                        max={1.8}
                        step={0.05}
                        value={appearance.midBody.shortArmClawSharpness}
                        onChange={(e) =>
                          updateMidBody({ shortArmClawSharpness: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>
                  </div>
                </section>
              )}

              {/* 4. TORSO (RIBCAGE, DORSAL SPIKES & SPIDER MID-LIMBS) */}
              {showSection('torso') && (
                <section className="rounded-lg bg-[#0f1f18] border border-[#223e30] p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#67e8f9]">
                      4. Torso, Rib-Cage Membrage & Spider Mid-Limbs
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="toggle-rib-membrane"
                        aria-pressed={appearance.torso.ribMembraneVisible}
                        onClick={() =>
                          updateTorso({ ribMembraneVisible: !appearance.torso.ribMembraneVisible })
                        }
                        className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                          appearance.torso.ribMembraneVisible
                            ? 'bg-[#2a131a] border-[#fb7185]/70 text-[#ffe4e6]'
                            : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b]'
                        }`}
                      >
                        {appearance.torso.ribMembraneVisible ? '✓ Rib-Cage Membrage' : 'Ribs Covered'}
                      </button>
                      <label className="flex items-center gap-1.5 rounded bg-[#0b1712] border border-[#203c2e] px-2 py-1 text-[11px] text-[#d2e7da] cursor-pointer">
                        <span>Tissue</span>
                        <input
                          type="color"
                          value={appearance.torso.ribMembraneColor}
                          onChange={(e) => updateTorso({ ribMembraneColor: e.target.value })}
                          className="w-5 h-4 bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Base Torso Length & Body Scale */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#e2f5ea]">
                          Torso Length{' '}
                          <span className="text-[10px] font-normal text-[#8bb59b]">
                            (
                            {appearance.torsoLength >= 1.52
                              ? '3 leg pairs'
                              : appearance.torsoLength > 1.25 || appearance.abdomen.abdomenLength > 1.65
                                ? '2 leg pairs'
                                : '1 leg pair'}
                            )
                          </span>
                        </span>
                        <span className="font-mono-tabular text-[#67e8f9]" data-testid="editor-torso-value">
                          {appearance.torsoLength.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        data-testid="editor-torso-slider"
                        min={0.75}
                        max={1.55}
                        step={0.05}
                        value={appearance.torsoLength}
                        onChange={(e) =>
                          onChangeAppearance({
                            ...appearance,
                            torsoLength: parseFloat(e.target.value),
                          })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#e2f5ea]">Overall Body Scale</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.bodyScale.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.85}
                        max={1.45}
                        step={0.05}
                        value={appearance.bodyScale}
                        onChange={(e) =>
                          onChangeAppearance({
                            ...appearance,
                            bodyScale: parseFloat(e.target.value),
                          })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Dorsal Spikes */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-[#1b3327]">
                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Dorsal Spike Density</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.torso.dorsalSpikeDensity}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={10}
                        step={1}
                        value={appearance.torso.dorsalSpikeDensity}
                        onChange={(e) =>
                          updateTorso({ dorsalSpikeDensity: parseInt(e.target.value, 10) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Spike Length</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.torso.dorsalSpikeLength.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={1.8}
                        step={0.05}
                        value={appearance.torso.dorsalSpikeLength}
                        onChange={(e) =>
                          updateTorso({ dorsalSpikeLength: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Spike Curvature</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.torso.dorsalSpikeCurve.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-0.5}
                        max={0.9}
                        step={0.05}
                        value={appearance.torso.dorsalSpikeCurve}
                        onChange={(e) =>
                          updateTorso({ dorsalSpikeCurve: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Spider-Like Mid-Limbs */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-[#1b3327] items-center">
                    <div>
                      <div className="text-xs font-semibold text-[#d2e7da] mb-1.5">
                        Spider-Like Mid-Limbs
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {([4, 6, 8] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            data-testid={`spider-limbs-${cnt}`}
                            onClick={() => updateTorso({ spiderLimbsCount: cnt })}
                            className={`px-2 py-1.5 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                              appearance.torso.spiderLimbsCount === cnt
                                ? 'bg-[#163428] border-[#67e8f9] text-[#f0fdf4]'
                                : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b] hover:text-[#e2f5ea]'
                            }`}
                          >
                            {cnt} Legs
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Spider Limb Length</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.torso.spiderLimbLength.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.6}
                        max={1.7}
                        step={0.05}
                        value={appearance.torso.spiderLimbLength}
                        onChange={(e) =>
                          updateTorso({ spiderLimbLength: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Joint Articulation</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.torso.spiderLimbArticulation.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={1.4}
                        step={0.05}
                        value={appearance.torso.spiderLimbArticulation}
                        onChange={(e) =>
                          updateTorso({ spiderLimbArticulation: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Classic Anatomical Feature Toggles */}
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#1b3327]">
                    {FEATURE_OPTIONS.map((feat) => {
                      const active = appearance.features[feat.key];
                      return (
                        <button
                          key={feat.key}
                          type="button"
                          data-testid={`editor-feature-${feat.key}`}
                          aria-pressed={active}
                          onClick={() => toggleFeature(feat.key)}
                          className={`px-2.5 py-1.5 rounded text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[#152e23] border-[#a3e635]/65 text-[#f0fdf4]'
                              : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b] hover:text-[#e2f5ea]'
                          }`}
                        >
                          {active ? `✓ ${feat.label}` : feat.label}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 5. ELONGATED ABDOMEN (BROOD SAC & REAR SCALES) */}
              {showSection('abdomen') && (
                <section className="rounded-lg bg-[#0f1f18] border border-[#223e30] p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#67e8f9]">
                      5. Elongated Abdomen (Brood Sac & Rear Scales)
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="toggle-widen-abdomen"
                        aria-pressed={appearance.abdomen.widenAbdomen}
                        onClick={() =>
                          updateAbdomen({ widenAbdomen: !appearance.abdomen.widenAbdomen })
                        }
                        className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                          appearance.abdomen.widenAbdomen
                            ? 'bg-[#163428] border-[#a3e635]/70 text-[#f0fdf4]'
                            : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b] hover:text-[#e2f5ea]'
                        }`}
                      >
                        {appearance.abdomen.widenAbdomen ? '✓ Widen Abdomen' : 'Widen Abdomen'}
                      </button>

                      <button
                        type="button"
                        data-testid="toggle-birthing-sac"
                        aria-pressed={appearance.abdomen.birthingSacEnabled}
                        onClick={() =>
                          updateAbdomen({
                            birthingSacEnabled: !appearance.abdomen.birthingSacEnabled,
                          })
                        }
                        className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                          appearance.abdomen.birthingSacEnabled
                            ? 'bg-[#0e2d38] border-[#22d3ee]/70 text-[#e0f2fe]'
                            : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b] hover:text-[#e2f5ea]'
                        }`}
                      >
                        {appearance.abdomen.birthingSacEnabled
                          ? '✓ Secondary Birthing Sac'
                          : 'Secondary Birthing Sac'}
                      </button>

                      {appearance.abdomen.birthingSacEnabled && (
                        <button
                          type="button"
                          data-testid="toggle-birthing-transfer"
                          aria-pressed={appearance.abdomen.birthingTransferActive}
                          onClick={() =>
                            updateAbdomen({
                              birthingTransferActive: !appearance.abdomen.birthingTransferActive,
                            })
                          }
                          className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                            appearance.abdomen.birthingTransferActive
                              ? 'bg-[#132f2c] border-[#5eead4]/70 text-[#ccfbf1]'
                              : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b] hover:text-[#e2f5ea]'
                          }`}
                        >
                          {appearance.abdomen.birthingTransferActive
                            ? '✓ Transfer Canal Flow'
                            : 'Transfer Canal Flow'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#e2f5ea]">Abdomen Length</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.abdomen.abdomenLength.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        data-testid="editor-abdomen-length-slider"
                        min={0.8}
                        max={2.2}
                        step={0.05}
                        value={appearance.abdomen.abdomenLength}
                        onChange={(e) =>
                          updateAbdomen({ abdomenLength: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#e2f5ea]">Abdomen Posture / Angle</span>
                        <span className="font-mono-tabular text-[#67e8f9]" data-testid="editor-posture-value">
                          {appearance.abdomenPosture >= 0 ? '+' : ''}
                          {appearance.abdomenPosture.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        data-testid="editor-posture-slider"
                        min={-0.35}
                        max={0.35}
                        step={0.05}
                        value={appearance.abdomenPosture}
                        onChange={(e) =>
                          onChangeAppearance({
                            ...appearance,
                            abdomenPosture: parseFloat(e.target.value),
                          })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Brood Sac Scale</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.abdomen.broodSacScale.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.7}
                        max={1.6}
                        step={0.05}
                        value={appearance.abdomen.broodSacScale}
                        onChange={(e) =>
                          updateAbdomen({ broodSacScale: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Simultaneous Left & Right Brood Sac Width, Depth, Symmetry & Proximity */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#1b3327]">
                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">
                          Brood Sac Width (L & R)
                        </span>
                        <span
                          className="font-mono-tabular text-[#67e8f9]"
                          data-testid="editor-brood-width-value"
                        >
                          {appearance.abdomen.broodSacWidth.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        data-testid="editor-brood-width-slider"
                        min={0.55}
                        max={1.85}
                        step={0.05}
                        value={appearance.abdomen.broodSacWidth}
                        onChange={(e) =>
                          updateAbdomen({ broodSacWidth: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">
                          Brood Sac Depth (L & R)
                        </span>
                        <span
                          className="font-mono-tabular text-[#67e8f9]"
                          data-testid="editor-brood-depth-value"
                        >
                          {appearance.abdomen.broodSacDepth.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        data-testid="editor-brood-depth-slider"
                        min={0.55}
                        max={1.85}
                        step={0.05}
                        value={appearance.abdomen.broodSacDepth}
                        onChange={(e) =>
                          updateAbdomen({ broodSacDepth: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">
                          Brood Sac Left/Right Symmetry
                        </span>
                        <span
                          className="font-mono-tabular text-[#67e8f9]"
                          data-testid="editor-brood-symmetry-value"
                        >
                          {Math.abs(appearance.abdomen.broodSacSymmetry) < 0.03
                            ? 'Symmetric'
                            : appearance.abdomen.broodSacSymmetry < 0
                              ? `Left ${Math.round(Math.abs(appearance.abdomen.broodSacSymmetry) * 100)}%`
                              : `Right ${Math.round(appearance.abdomen.broodSacSymmetry * 100)}%`}
                        </span>
                      </div>
                      <input
                        type="range"
                        data-testid="editor-brood-symmetry-slider"
                        min={-0.5}
                        max={0.5}
                        step={0.05}
                        value={appearance.abdomen.broodSacSymmetry}
                        onChange={(e) =>
                          updateAbdomen({ broodSacSymmetry: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-[#7ca68e] mt-0.5">
                        <span>Left Bias</span>
                        <span>Balanced</span>
                        <span>Right Bias</span>
                      </div>
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">
                          Brood Sac Abdominal Proximity
                        </span>
                        <span
                          className="font-mono-tabular text-[#67e8f9]"
                          data-testid="editor-brood-proximity-value"
                        >
                          {appearance.abdomen.broodSacProximity >= 0 ? '+' : ''}
                          {appearance.abdomen.broodSacProximity.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        data-testid="editor-brood-proximity-slider"
                        min={-0.5}
                        max={0.5}
                        step={0.05}
                        value={appearance.abdomen.broodSacProximity}
                        onChange={(e) =>
                          updateAbdomen({ broodSacProximity: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-[#7ca68e] mt-0.5">
                        <span>Toward Tail</span>
                        <span>Nearer Torso</span>
                      </div>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                    <label className="block">
                      <span className="block text-xs font-semibold text-[#d2e7da] mb-1">
                        Brood Sac Contents
                      </span>
                      <select
                        data-testid="brood-contents-select"
                        value={appearance.abdomen.broodContents}
                        onChange={(e) =>
                          updateAbdomen({ broodContents: e.target.value as BroodSacContents })
                        }
                        className="w-full rounded bg-[#0b1712] border border-[#223e30] px-2.5 py-1.5 text-xs text-[#e2f5ea] cursor-pointer"
                      >
                        {EGG_CONTENT_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div>
                      <div className="text-xs font-semibold text-[#d2e7da] mb-1">Egg Texture</div>
                      <div className="grid grid-cols-3 gap-1">
                        {EGG_TEXTURE_OPTIONS.map((tex) => (
                          <button
                            key={tex.id}
                            type="button"
                            onClick={() => updateAbdomen({ eggTexture: tex.id })}
                            className={`px-1.5 py-1.5 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                              appearance.abdomen.eggTexture === tex.id
                                ? 'bg-[#163428] border-[#67e8f9] text-[#f0fdf4]'
                                : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b]'
                            }`}
                          >
                            {tex.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center justify-between gap-2 rounded bg-[#0b1712] border border-[#203c2e] px-3 py-2 text-xs text-[#d2e7da] cursor-pointer mt-4 sm:mt-0">
                      <span>Egg Color</span>
                      <input
                        type="color"
                        value={appearance.abdomen.eggColor}
                        onChange={(e) => updateAbdomen({ eggColor: e.target.value })}
                        className="w-7 h-5 bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#1b3327]">
                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Rear Scales Length</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.abdomen.rearScaleLength.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={1.8}
                        step={0.05}
                        value={appearance.abdomen.rearScaleLength}
                        onChange={(e) =>
                          updateAbdomen({ rearScaleLength: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Rear Scales Serration</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {Math.round(appearance.abdomen.rearScaleSerration * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={appearance.abdomen.rearScaleSerration}
                        onChange={(e) =>
                          updateAbdomen({ rearScaleSerration: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>
                  </div>

                  {appearance.abdomen.birthingSacEnabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#1b3327]">
                      <label className="block">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-semibold text-[#bae6fd]">
                            Birthing Sac (Sac 2) Scale
                          </span>
                          <span
                            className="font-mono-tabular text-[#67e8f9]"
                            data-testid="editor-birthing-sac-scale-value"
                          >
                            {appearance.abdomen.birthingSacScale.toFixed(2)}x
                          </span>
                        </div>
                        <input
                          type="range"
                          data-testid="editor-birthing-sac-scale-slider"
                          min={0.65}
                          max={1.65}
                          step={0.05}
                          value={appearance.abdomen.birthingSacScale}
                          onChange={(e) =>
                            updateAbdomen({ birthingSacScale: parseFloat(e.target.value) })
                          }
                          className="w-full accent-[#22d3ee] cursor-pointer"
                        />
                      </label>

                      <label className="block">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-semibold text-[#bae6fd]">
                            Sac 1 → Sac 2 Canal Spacing
                          </span>
                          <span
                            className="font-mono-tabular text-[#67e8f9]"
                            data-testid="editor-birthing-sac-offset-value"
                          >
                            {appearance.abdomen.birthingSacOffset >= 0 ? '+' : ''}
                            {appearance.abdomen.birthingSacOffset.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          data-testid="editor-birthing-sac-offset-slider"
                          min={-0.4}
                          max={0.4}
                          step={0.05}
                          value={appearance.abdomen.birthingSacOffset}
                          onChange={(e) =>
                            updateAbdomen({ birthingSacOffset: parseFloat(e.target.value) })
                          }
                          className="w-full accent-[#22d3ee] cursor-pointer"
                        />
                        <div className="flex justify-between text-[10px] text-[#7ca68e] mt-0.5">
                          <span>Tight</span>
                          <span>Balanced</span>
                          <span>Extended</span>
                        </div>
                      </label>
                    </div>
                  )}
                </section>
              )}

              {/* 6. SPIKY SEGMENTED TAIL & BONE MACE WEAPON */}
              {showSection('tail') && (
                <section className="rounded-lg bg-[#0f1f18] border border-[#223e30] p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#67e8f9]">
                      6. Spiky Segmented Tail & Bone-Spike Mace
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="toggle-tail-mace"
                        aria-pressed={appearance.tail.maceEnabled}
                        onClick={() => updateTail({ maceEnabled: !appearance.tail.maceEnabled })}
                        className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                          appearance.tail.maceEnabled
                            ? 'bg-[#163428] border-[#a3e635]/70 text-[#f0fdf4]'
                            : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b]'
                        }`}
                      >
                        {appearance.tail.maceEnabled ? '✓ Bone Mace Club' : 'Bone Mace Off'}
                      </button>
                      <button
                        type="button"
                        data-testid="toggle-tail-knife"
                        aria-pressed={appearance.tail.knifeEndEnabled}
                        onClick={() =>
                          updateTail({ knifeEndEnabled: !appearance.tail.knifeEndEnabled })
                        }
                        className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                          appearance.tail.knifeEndEnabled
                            ? 'bg-[#163428] border-[#67e8f9]/80 text-[#f0fdf4]'
                            : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b] hover:text-[#e2f5ea]'
                        }`}
                      >
                        {appearance.tail.knifeEndEnabled ? '✓ Sharp Knife End' : 'Sharp Knife End'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Base Tail Length</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.tailScale.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.8}
                        max={1.8}
                        step={0.05}
                        value={appearance.tailScale}
                        onChange={(e) =>
                          onChangeAppearance({
                            ...appearance,
                            tailScale: parseFloat(e.target.value),
                          })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Tail Segments</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.tail.segmentCount}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={3}
                        max={12}
                        step={1}
                        value={appearance.tail.segmentCount}
                        onChange={(e) =>
                          updateTail({ segmentCount: parseInt(e.target.value, 10) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Dramatic Extension</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {Math.round(appearance.tail.dramaticExtension * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={appearance.tail.dramaticExtension}
                        onChange={(e) =>
                          updateTail({ dramaticExtension: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Bone Mace Head Size</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.tail.maceSize.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={1.8}
                        step={0.05}
                        value={appearance.tail.maceSize}
                        onChange={(e) => updateTail({ maceSize: parseFloat(e.target.value) })}
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-[#d2e7da]">Mace Spike Count</span>
                        <span className="font-mono-tabular text-[#67e8f9]">
                          {appearance.tail.maceSpikeCount} Spikes
                        </span>
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={16}
                        step={1}
                        value={appearance.tail.maceSpikeCount}
                        onChange={(e) =>
                          updateTail({ maceSpikeCount: parseInt(e.target.value, 10) })
                        }
                        className="w-full accent-[#22d3ee] cursor-pointer"
                      />
                    </label>
                  </div>
                </section>
              )}

              {/* 7. RAPTORIAL FORELIMBS & DIGITIGRADE HIND LEGS */}
              {showSection('limbs') && (
                <section className="rounded-lg bg-[#0f1f18] border border-[#223e30] p-4 space-y-3.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#67e8f9]">
                    {appearance.limbs.forelimbType === 'monstrous_wings'
                      ? '7. Monstrous Wings & Digitigrade Hind Legs'
                      : '7. Raptorial Forelimbs & Digitigrade Hind Legs'}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <div className="text-xs font-semibold text-[#d2e7da] mb-1.5">
                        Forelimb Structure
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'raptorial_2finger', label: 'Raptorial 2-Finger' },
                            { id: 'legacy', label: 'Classic Claws' },
                            { id: 'monstrous_wings', label: 'Monstrous Wings' },
                          ] as { id: ForelimbType; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateLimbs({ forelimbType: opt.id })}
                            className={`px-2.5 py-1.5 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                              appearance.limbs.forelimbType === opt.id
                                ? 'bg-[#163428] border-[#67e8f9] text-[#f0fdf4]'
                                : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-[#d2e7da] mb-1.5">
                        Hind Leg Gait Kinematics
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'digitigrade', label: 'Digitigrade (Z-Bend)' },
                            { id: 'plantigrade', label: 'Plantigrade' },
                          ] as { id: HindLegType; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateLimbs({ hindLegType: opt.id })}
                            className={`px-2.5 py-1.5 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                              appearance.limbs.hindLegType === opt.id
                                ? 'bg-[#163428] border-[#67e8f9] text-[#f0fdf4]'
                                : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {appearance.limbs.forelimbType === 'monstrous_wings' && (
                    <div className="rounded-lg bg-[#11231b] border border-[#264736] p-3">
                      <div className="text-xs font-semibold text-[#d2e7da] mb-1">
                        Wing Glide
                      </div>
                      <p className="text-[11px] leading-relaxed text-[#9ec2ad]">
                        The wings replace the claw forelimbs. Hold{' '}
                        <strong className="font-semibold text-[#f0fdf4]">Space</strong> in the
                        air to glide — lower, slower and faster than the canopy glide — and tap{' '}
                        <strong className="font-semibold text-[#f0fdf4]">Space</strong> mid-air to
                        beat the wings for a burst of height (1.6 s cooldown).
                      </p>
                    </div>
                  )}

                  {appearance.limbs.forelimbType === 'legacy' && (
                    <div>
                      <div className="text-xs font-semibold text-[#8bb59b] mb-1.5">
                        Classic Claw Morphology
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {CLAW_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeAppearance({ ...appearance, clawStyle: opt.id })}
                            className={`px-2.5 py-1.5 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                              appearance.clawStyle === opt.id
                                ? 'bg-[#163428] border-[#67e8f9] text-[#f0fdf4]'
                                : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#1b3327] items-center">
                    <button
                      type="button"
                      data-testid="toggle-nonslip-pad"
                      aria-pressed={appearance.limbs.nonSlipPadVisible}
                      onClick={() =>
                        updateLimbs({ nonSlipPadVisible: !appearance.limbs.nonSlipPadVisible })
                      }
                      className={`px-3 py-2 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                        appearance.limbs.nonSlipPadVisible
                          ? 'bg-[#163428] border-[#a3e635]/70 text-[#f0fdf4]'
                          : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b]'
                      }`}
                    >
                      {appearance.limbs.nonSlipPadVisible
                        ? '✓ Non-Slip Pad Grip Visible'
                        : 'Non-Slip Pad Grip Hidden'}
                    </button>

                    <div className="grid grid-cols-3 gap-1">
                      {PAD_TEXTURE_OPTIONS.map((pad) => (
                        <button
                          key={pad.id}
                          type="button"
                          onClick={() => updateLimbs({ nonSlipPadTexture: pad.id })}
                          className={`px-2 py-1.5 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                            appearance.limbs.nonSlipPadTexture === pad.id
                              ? 'bg-[#163428] border-[#67e8f9] text-[#f0fdf4]'
                              : 'bg-[#0b1712] border-[#203c2e] text-[#8bb59b]'
                          }`}
                        >
                          {pad.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
