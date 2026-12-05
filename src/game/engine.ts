import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  BESTIARY_ENTRIES,
  BestiaryEntry,
  BestiaryMap,
  countDiscoveredFauna,
  createInitialBestiaryProgress,
  getBestiaryEntry,
  recordFaunaEncounter,
  recordFaunaKill,
} from './bestiary';
import {
  CharacterAppearance,
  computeBroodStats,
  computeMatriarchStats,
  createDefaultAppearance,
  createInitialEvolutionState,
  EvolutionState,
  EvolutionUpgradeId,
  getEvolvedFormName,
  purchaseUpgrade,
  resolveEvolvedForm,
  sanitizeAppearance,
} from './evolution';
import {
  buildAlly3D,
  buildEgg3D,
  buildEnemy3D,
  buildFirstPersonRig,
  buildNest3D,
  buildNestPreview3D,
  buildPickup3D,
  buildProp3D,
  buildTree3D,
  buildXenogorgon3DMesh,
  createSharedTextures,
  detectSoftwareWebGL,
  disposeObject3D,
  Enemy3DRig,
  FirstPersonRig,
  Nest3DHandle,
  SharedTextures,
  Tree3DHandle,
  XenogorgonRig,
} from './models3d';
import { renderMinimap } from './renderer';
import {
  ACID_MELT_DURATION,
  ACID_MELT_TICK_DAMAGE,
  ACID_SPIT_COOLDOWN,
  ACID_SPIT_DIRECT_DAMAGE,
  ACID_SPIT_SPEED,
  ACID_SPIT_SPLASH_DAMAGE,
  ACID_SPIT_SPLASH_RADIUS,
  calculateDayNumber,
  calculateThreatLevel,
  canLayBroodEgg,
  CHUNK_SIZE,
  clamp,
  computeRearAbdomenEggPosition,
  DRONE_EGG_HUNGER_COST,
  EGG_HUNGER_COST,
  EGG_LAY_DURATION,
  ENEMY_LEASH_SECONDS,
  evaluateNestSite,
  getBiomeDisplayName,
  getNestSuitabilityName,
  getWeatherModifiers,
  isTargetInCone,
  LEAP_AOE_RADIUS,
  LEAP_COOLDOWN,
  LEAP_DISTANCE,
  LEAP_DURATION,
  lerp,
  lerpAngle,
  MAX_CONCURRENT_ATTACKERS,
  NEST_MAX_FOOD,
  NEST_REINFORCE_WOOD_COST,
  normalizeAngle,
  pickBiomeWeather,
  resolveCircleObstaclePush,
  ROAR_COOLDOWN,
  SLASH_ARC_RAD,
  SLASH_COOLDOWN,
  stepSurvivalResources,
  THERMAL_HALF_ANGLE,
} from './rules';
import {
  AcidCrater,
  buildChunkClutter3D,
  buildTerrainChunkMesh,
  createGroundDetailTextures,
  deformTerrainAcidCrater,
  getCraterOffset2D,
  getTerrainHeight2D,
  getTerrainHeightMeters,
  GroundDetailTextures,
  WORLD_SCALE,
} from './terrain3d';
import {
  AcousticCue,
  AcousticRipple,
  BiomeId,
  BroodEgg,
  Enemy,
  EnemyKind,
  EvolvedForm,
  FloatingText,
  GamePhase,
  Hatchling,
  HudSnapshot,
  NestPreview,
  NestWall,
  Particle,
  PlayerNest,
  PlayerState,
  ProjectedFloatText,
  Projectile,
  RunSummary,
  ScorchDecal,
  ViewMode,
  WeatherKind,
  WorldChunk,
} from './types';
import { generateChunk, getBiomeAt } from './worldGen';

const PARTICLE_POOL_SIZE = 240;
const FLOAT_TEXT_POOL_SIZE = 44;
const RIPPLE_POOL_SIZE = 20;
const BEST_SCORE_STORAGE_KEY = 'xenogorgon_best_score_v1';
const BESTIARY_STORAGE_KEY = 'xenogorgon_bestiary_v1';
const APPEARANCE_STORAGE_KEY = 'xenogorgon_appearance_v1';

const SPORE_COUNT = 180;
const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _tmpColor = new THREE.Color();
const _bgColor = new THREE.Color();
const _raycaster = new THREE.Raycaster();
const _rayOrigin = new THREE.Vector3();
const _rayDown = new THREE.Vector3(0, -1, 0);
const _eggSocketWorld = new THREE.Vector3();

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onOverlayUpdate?: (texts: ProjectedFloatText[], cues: AcousticCue[]) => void;
  onPhaseChange: (phase: GamePhase, summary?: RunSummary) => void;
  onBestiaryChange?: (bestiary: BestiaryMap) => void;
  onBestiaryUnlock?: (entry: BestiaryEntry) => void;
  onEvolutionChange?: (evolution: EvolutionState, biomass: number) => void;
  onAppearanceChange?: (appearance: CharacterAppearance) => void;
}

interface PropVisualEntry {
  kind: string;
  group: THREE.Group;
  treeHandle?: Tree3DHandle;
  isStump?: boolean;
  charred?: boolean;
}

export class GameEngine {
  private container: HTMLElement;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private callbacks: EngineCallbacks;
  public audio = new SoundEngine();

  // Three.js Scene & Renderer
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremEnvTex: THREE.Texture | null = null;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private isSoftwareGl = false;
  private textures: SharedTextures;
  private groundTextures: GroundDetailTextures;
  private groundMat: THREE.MeshStandardMaterial;

  // Player 3D Rigs
  private thirdPersonRig!: XenogorgonRig;
  private fpRig!: FirstPersonRig;
  private fpHolder = new THREE.Group();
  private viewMode: ViewMode = 'first';
  private pointerLocked = false;
  private contextLost = false;

  // Dynamic 3D Entity Meshes
  private terrainMeshes = new Map<string, THREE.Mesh>();
  private clutterGroups = new Map<string, THREE.Group>();
  private propMeshes = new Map<number, PropVisualEntry>();
  private pickupMeshes = new Map<number, THREE.Group>();
  private enemyMeshes = new Map<number, Enemy3DRig>();
  private eggMeshes = new Map<number, THREE.Group>();
  private allyMeshes = new Map<number, { group: THREE.Group; matured: boolean; variant: string }>();
  private projectileMeshes = new Map<number, THREE.Mesh>();
  private decalMeshes = new Map<number, THREE.Mesh>();
  private nestVisual: { handle: Nest3DHandle; x: number; y: number; suitability: string; reinforcement: number } | null = null;
  private nestPreviewVisual: ReturnType<typeof buildNestPreview3D> | null = null;

  // Instanced 3D Particles, Atmospheric Spores & Pooled Acoustic Ripple Rings
  private particleInstanced: THREE.InstancedMesh;
  private sporePoints: THREE.Points;
  private sporeMat: THREE.PointsMaterial;
  private sporePositions: Float32Array;
  private sporeSeeds: Float32Array;
  private ripplePool: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
  private slashArcMesh: THREE.Mesh;
  private slashArcMat: THREE.MeshBasicMaterial;
  private lastRenderDt = 0.016;

  private rafId: number | null = null;
  private paceTimeoutId: number | null = null;
  private lastTimestamp = 0;
  private resizeObserver: ResizeObserver | null = null;
  private viewW = 1280;
  private viewH = 720;

  private phase: GamePhase = 'title';
  private seed = 482917;
  private nextEntityId = 1;
  private time = 0;
  private elapsedSec = 0;
  private score = 0;
  private bestScore = 0;
  private kills = 0;
  private hatchlingsHatched = 0;
  private lastDamageSource = 'Jungle Predators';

  private hitstopTimer = 0;
  private trauma = 0;
  private spawnTimer = 2.5;
  private ambientTimer = 0.25;
  private hudSyncTimer = 0;
  private overlaySyncTimer = 0;
  private stepRippleTimer = 0;
  private alertLevel = 0;
  private hunterSquadCooldown = 18;
  private bossSpawnTimer = 85;
  private acidHealTick = 0;
  private ventHealTick = 0;
  private recentEggLayTimer = 0;

  private chunks = new Map<string, WorldChunk>();
  private activeChunks: WorldChunk[] = [];
  private nest: PlayerNest | null = null;
  private nestPreview: NestPreview | null = null;
  private nestBuildMode = false;
  private acousticRipples: AcousticRipple[] = [];
  private enemies: Enemy[] = [];
  private eggs: BroodEgg[] = [];
  private hatchlings: Hatchling[] = [];
  private projectiles: Projectile[] = [];
  private scorchDecals: ScorchDecal[] = [];
  private acidCraters: AcidCrater[] = [];
  private slashAnimTimer = 0;
  private slashAnimDir = 1;
  private particles: Particle[] = [];
  private particleCursor = 0;
  private weatherKind: WeatherKind = 'clear';
  private activeWeatherVisual: WeatherKind = 'clear';
  private weatherIntensity = 0;
  private weatherTimer = 0;
  private weatherCooldown = 11;
  private forcedWeather: WeatherKind | null = null;
  private floatingTexts: FloatingText[] = [];
  private floatTextCursor = 0;

  private player!: PlayerState;
  private bestiary: BestiaryMap = createInitialBestiaryProgress();
  private biomass = 0;
  private wood = 0;
  private evolution: EvolutionState = createInitialEvolutionState();
  private appearance: CharacterAppearance = createDefaultAppearance();
  private modalFrozen = false;

  // Input state
  private keysHeld = new Set<string>();
  private justPressed = new Set<string>();
  private mouseLeftHeld = false;
  private mouseLeftBuffered = 0;
  private mouseRightHeld = false;
  private isDraggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.bestScore = this.loadBestScore();
    this.bestiary = this.loadBestiary();
    this.appearance = this.loadAppearance();

    // Probe software WebGL renderer before creating main renderer
    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    this.isSoftwareGl = detectSoftwareWebGL(probeGl);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.dataset.testid = 'game-canvas';
    this.container.appendChild(this.renderer.domElement);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0f231a');
    this.fog = new THREE.FogExp2('#132d22', 0.015);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.12, 160);
    this.camera.add(this.fpHolder);
    this.scene.add(this.camera);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.pmremEnvTex = pmrem.fromScene(roomEnv, 0.04).texture;
      this.scene.environment = this.pmremEnvTex;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      // Fallback safely if PMREM unavailable
    }

    // Canopy green sky bounce / dark humus earth bounce
    this.hemiLight = new THREE.HemisphereLight('#86efac', '#142018', 0.85);
    this.scene.add(this.hemiLight);

    // Warm golden canopy-filtered directional sun with soft shadows
    this.sunLight = new THREE.DirectionalLight('#ffecc4', 1.9);
    this.sunLight.position.set(18, 32, 14);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowRes = this.isSoftwareGl ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.03;
    this.sunLight.shadow.radius = 3;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle cool canopy-sky rim light opposing sunLight so dark sculpted chitin separates cleanly
    this.rimLight = new THREE.DirectionalLight('#7ec8e3', 0.72);
    this.rimLight.position.set(-16, 14, -14);
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    this.textures = createSharedTextures(maxAniso);
    this.groundTextures = createGroundDetailTextures(maxAniso);
    this.groundMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.groundTextures.map,
      bumpMap: this.groundTextures.bumpMap,
      bumpScale: 0.045,
      roughnessMap: this.groundTextures.roughnessMap,
      roughness: 0.92,
      metalness: 0.03,
    });

    // Instanced 3D particles (fire, acid, wood splinters, jungle leaves)
    const pGeo = new THREE.DodecahedronGeometry(0.16, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.particleInstanced = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_POOL_SIZE);
    this.particleInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleInstanced.frustumCulled = false;
    this.scene.add(this.particleInstanced);

    // Floating Atmospheric Spores / Canopy Embers
    this.sporePositions = new Float32Array(SPORE_COUNT * 3);
    this.sporeSeeds = new Float32Array(SPORE_COUNT * 3);
    for (let i = 0; i < SPORE_COUNT; i++) {
      this.sporeSeeds[i * 3] = (Math.random() - 0.5) * 44;
      this.sporeSeeds[i * 3 + 1] = 0.4 + Math.random() * 6.5;
      this.sporeSeeds[i * 3 + 2] = (Math.random() - 0.5) * 44;
      this.sporePositions[i * 3] = this.sporeSeeds[i * 3];
      this.sporePositions[i * 3 + 1] = this.sporeSeeds[i * 3 + 1];
      this.sporePositions[i * 3 + 2] = this.sporeSeeds[i * 3 + 2];
    }
    const sporeGeo = new THREE.BufferGeometry();
    sporeGeo.setAttribute('position', new THREE.BufferAttribute(this.sporePositions, 3));
    this.sporeMat = new THREE.PointsMaterial({
      color: '#a7f3d0',
      map: this.textures.glowSprite,
      size: 0.24,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sporePoints = new THREE.Points(sporeGeo, this.sporeMat);
    this.sporePoints.frustumCulled = false;
    this.scene.add(this.sporePoints);

    // Pooled 3D Ground Acoustic Ripple Rings
    const ringGeo = new THREE.RingGeometry(0.84, 1.0, 32);
    ringGeo.rotateX(-Math.PI * 0.5);
    for (let i = 0; i < RIPPLE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#67e8f9',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.ripplePool.push({ mesh, mat });
    }

    // 3D Claw Slash Arc
    const slashGeo = new THREE.RingGeometry(0.8, 2.2, 20, 1, -Math.PI * 0.42, Math.PI * 0.84);
    slashGeo.rotateX(-Math.PI * 0.5);
    this.slashArcMat = new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.slashArcMesh = new THREE.Mesh(slashGeo, this.slashArcMat);
    this.slashArcMesh.visible = false;
    this.scene.add(this.slashArcMesh);

    this.initPools();
    this.rebuildPlayer3DRigs();

    this.callbacks.onBestiaryChange?.(this.bestiary);
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.callbacks.onAppearanceChange?.(this.appearance);

    this.resetWorld(this.seed, 'title');
    this.attachEvents();
    this.updateCanvasSize();
  }

  private rebuildPlayer3DRigs(): void {
    if (this.thirdPersonRig) {
      this.scene.remove(this.thirdPersonRig.root);
      this.thirdPersonRig.dispose();
    }
    if (this.fpRig) {
      this.fpHolder.remove(this.fpRig.root);
      this.fpRig.dispose();
    }
    this.thirdPersonRig = buildXenogorgon3DMesh(this.appearance, this.evolution, this.textures);
    this.scene.add(this.thirdPersonRig.root);

    this.fpRig = buildFirstPersonRig(this.appearance, this.evolution, this.textures);
    this.fpHolder.add(this.fpRig.root);
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
    this.minimapCtx = canvas ? canvas.getContext('2d') : null;
  }

  public getViewMode(): ViewMode {
    return this.viewMode;
  }

  public toggleViewMode(): ViewMode {
    this.viewMode = this.viewMode === 'first' ? 'third' : 'first';
    this.emitHud();
    return this.viewMode;
  }

  public requestPointerLock(): void {
    if (this.phase !== 'playing' || this.modalFrozen) return;
    try {
      const p = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch {
      // Ignore if pointer lock restricted in sandboxed iframe
    }
  }

  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // Ignore
    }
  }

  public setModalFrozen(frozen: boolean): void {
    this.modalFrozen = frozen;
    if (frozen) {
      this.clearInputState();
      this.exitPointerLock();
    }
    this.syncAmbient(0);
  }

  public getBestiary(): BestiaryMap {
    return this.bestiary;
  }

  public getEvolution(): EvolutionState {
    return this.evolution;
  }

  public getBiomass(): number {
    return this.biomass;
  }

  public getAppearance(): CharacterAppearance {
    return this.appearance;
  }

  public grantBiomass(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.biomass += Math.floor(amount);
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.emitHud();
  }

  public purchaseEvolutionUpgrade(id: EvolutionUpgradeId): boolean {
    const res = purchaseUpgrade(this.evolution, this.biomass, id);
    if (!res.purchased) return false;

    const prevForm = resolveEvolvedForm(this.evolution);
    const prevMaxHpBonus = computeMatriarchStats(this.evolution, this.appearance).maxHpBonus;
    this.evolution = res.nextState;
    this.biomass = res.nextBiomass;

    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    if (matStats.maxHpBonus > prevMaxHpBonus) {
      const nextMaxHp = 100 + matStats.maxHpBonus;
      const gained = Math.max(0, nextMaxHp - this.player.maxHp);
      this.player.maxHp = nextMaxHp;
      this.player.hp = clamp(this.player.hp + gained, 0, this.player.maxHp);
      this.player.ghostHp = Math.max(this.player.ghostHp, this.player.hp);
    }
    this.player.radius = 21 * matStats.radiusMultiplier;

    if (id === 'broodDps' || id === 'broodBranch') {
      const broodStats = computeBroodStats(this.evolution);
      for (const h of this.hatchlings) {
        const diff = Math.max(0, broodStats.maxHp - h.maxHp);
        h.maxHp = broodStats.maxHp;
        h.hp = clamp(h.hp + diff, 0, h.maxHp);
        h.radius = 11 + this.evolution.broodDps * 0.9;
      }
    }

    this.rebuildPlayer3DRigs();
    this.audio.unlock();
    this.audio.playHatch();
    const newForm = resolveEvolvedForm(this.evolution);
    if (newForm !== prevForm && newForm !== 'base') {
      this.spawnFloatingText(this.player.x, this.player.y, `APEX: ${getEvolvedFormName(newForm)}!`, '#fde047', 1.3, '⚡');
    } else {
      this.spawnFloatingText(this.player.x, this.player.y, 'Evolved!', '#67e8f9', 1.15);
    }
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.emitHud();
    return true;
  }

  public setActiveEvolvedForm(form: EvolvedForm): void {
    if (
      (form === 'pyre_maw' && this.evolution.thermalBranch < 3) ||
      (form === 'stalker_arachnid' && this.evolution.mobilityBranch < 3) ||
      (form === 'brood_matriarch' && this.evolution.broodBranch < 3)
    ) {
      return;
    }
    this.evolution = { ...this.evolution, activeForm: form };
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    this.player.radius = 21 * matStats.radiusMultiplier;
    this.rebuildPlayer3DRigs();
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.emitHud();
  }

  public setAppearance(next: CharacterAppearance): void {
    this.appearance = sanitizeAppearance(next);
    this.saveAppearance(this.appearance);
    this.rebuildPlayer3DRigs();
    this.callbacks.onAppearanceChange?.(this.appearance);
  }

  public resetAppearance(): void {
    this.setAppearance(createDefaultAppearance());
  }

  public toggleNestBuildMode(): void {
    if (this.phase !== 'playing') return;
    this.nestBuildMode = !this.nestBuildMode;
    if (this.nestBuildMode) {
      this.player.isBreathing = false;
      this.updateNestPreview();
    } else {
      this.nestPreview = null;
    }
    this.emitHud();
  }

  public confirmNestPlacement(): boolean {
    if (this.phase !== 'playing') return false;
    this.updateNestPreview();
    const preview = this.nestPreview;
    if (!preview) return false;
    if (!preview.valid) {
      this.spawnFloatingText(preview.x, preview.y, 'Blocked — Choose Clear Ground', '#f87171', 0.95);
      return false;
    }

    const prevFoodBank = this.nest ? this.nest.larder.foodBank : 0;
    const prevMaxFood = this.nest ? this.nest.larder.maxFood : NEST_MAX_FOOD;
    const prevReinforce = this.nest ? this.nest.reinforcementLevel : 0;
    const angleToPlayer = Math.atan2(this.player.y - preview.y, this.player.x - preview.x);
    const entranceAngle = Number.isFinite(angleToPlayer) ? angleToPlayer : Math.PI * 0.25;
    const walls: NestWall[] = [];

    if (preview.suitability === 'defense') {
      const wallCount = 18;
      for (let i = 0; i < wallCount; i++) {
        const a = (i / wallCount) * Math.PI * 2;
        let diff = Math.abs(a - entranceAngle);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff < 0.42) continue;
        walls.push({
          x: preview.x + Math.cos(a) * (preview.radius + 8),
          y: preview.y + Math.sin(a) * (preview.radius + 8),
          radius: 22,
          kind: 'rock',
        });
      }
    }

    if (prevReinforce > 0) {
      this.appendWoodReinforceWalls(walls, preview.x, preview.y, preview.radius, entranceAngle, prevReinforce);
    }

    this.nest = {
      x: preview.x,
      y: preview.y,
      radius: preview.radius,
      suitability: preview.suitability,
      hatchMultiplier: preview.suitability === 'open' ? 2.5 : 1.8,
      reinforcementLevel: prevReinforce,
      entranceAngle,
      mound: { x: preview.x - 42, y: preview.y - 28, radius: 28 },
      larder: {
        x: preview.x - 32,
        y: preview.y + 42,
        radius: 24,
        foodBank: Math.min(prevFoodBank, prevMaxFood),
        maxFood: prevMaxFood,
      },
      vent: { x: preview.x + 42, y: preview.y - 34, radius: 24 },
      walls,
      canopyAlpha: 0.9,
      playerInside: Math.hypot(this.player.x - preview.x, this.player.y - preview.y) <= preview.radius - 6,
      scentAlertOutside: 0,
    };

    this.nestBuildMode = false;
    this.nestPreview = null;
    this.audio.playNestClaim();
    this.emitAcousticRipple(preview.x, preview.y, 260, 58, '#5eead4');
    this.spawnFloatingText(preview.x, preview.y, `${getNestSuitabilityName(preview.suitability)} Nest Built!`, '#5eead4', 1.18, '🪺');
    this.emitHud();
    return true;
  }

  private appendWoodReinforceWalls(
    walls: NestWall[],
    cx: number,
    cy: number,
    radius: number,
    entranceAngle: number,
    level: number
  ): void {
    const stakeCount = 8 + level * 4;
    for (let i = 0; i < stakeCount; i++) {
      const a = (i / stakeCount) * Math.PI * 2 + 0.16;
      let diff = Math.abs(a - entranceAngle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < 0.44) continue;
      const wx = cx + Math.cos(a) * (radius + 6);
      const wy = cy + Math.sin(a) * (radius + 6);
      const overlaps = walls.some((w) => Math.hypot(w.x - wx, w.y - wy) < 20);
      if (!overlaps) {
        walls.push({ x: wx, y: wy, radius: 15, kind: 'wood' });
      }
    }
  }

  public reinforceNest(): boolean {
    if (this.phase !== 'playing') return false;
    const p = this.player;
    if (!this.nest) {
      this.spawnFloatingText(p.x, p.y, 'Build a Nest First [B]', '#7dd3fc', 0.9);
      return false;
    }
    if (this.nest.reinforcementLevel >= 3) {
      this.spawnFloatingText(p.x, p.y, 'Nest Max Reinforced', '#34d399', 0.9);
      return false;
    }
    if (this.wood < NEST_REINFORCE_WOOD_COST) {
      this.spawnFloatingText(p.x, p.y, `Need ${NEST_REINFORCE_WOOD_COST} Wood (Chop Trees)`, '#fde68a', 0.9);
      return false;
    }

    this.wood -= NEST_REINFORCE_WOOD_COST;
    this.nest.reinforcementLevel += 1;
    this.nest.larder.maxFood += 50;
    this.appendWoodReinforceWalls(
      this.nest.walls,
      this.nest.x,
      this.nest.y,
      this.nest.radius,
      this.nest.entranceAngle,
      this.nest.reinforcementLevel
    );
    this.audio.playNestClaim();
    this.emitAcousticRipple(this.nest.x, this.nest.y, 240, 64, '#fde68a');
    this.spawnFloatingText(this.nest.x, this.nest.y, `Nest Reinforced Lv.${this.nest.reinforcementLevel}!`, '#fde68a', 1.12);
    this.emitHud();
    return true;
  }

  public depositToLarder(): boolean {
    if (this.phase !== 'playing') return false;
    const p = this.player;
    if (!this.nest) {
      this.spawnFloatingText(p.x, p.y, 'Build a Nest First [B]', '#7dd3fc', 0.9);
      return false;
    }
    const larder = this.nest.larder;
    if (!this.nest.playerInside) {
      this.spawnFloatingText(p.x, p.y, 'Enter Nest First', '#7dd3fc', 0.9);
      return false;
    }
    if (p.hunger <= 30) {
      this.spawnFloatingText(p.x, p.y, 'Too Hungry to Store', '#fbbf24', 0.9);
      return false;
    }
    if (larder.foodBank >= larder.maxFood) {
      this.spawnFloatingText(p.x, p.y, 'Larder Full', '#34d399', 0.9);
      return false;
    }
    const deposit = Math.min(25, Math.floor(p.hunger - 20), larder.maxFood - larder.foodBank);
    if (deposit <= 0) return false;
    p.hunger -= deposit;
    larder.foodBank += deposit;
    this.audio.playNestClaim();
    this.spawnFloatingText(larder.x, larder.y, `+${deposit} Stored`, '#6ee7b7', 1.05, '🍖', 'heal');
    this.emitHud();
    return true;
  }

  public triggerRoar(): void {
    if (this.phase !== 'playing') return;
    this.performRoar();
  }

  public triggerLeap(): void {
    if (this.phase !== 'playing') return;
    this.tryPerformLeap();
  }

  public layBroodEgg(): void {
    if (this.phase !== 'playing') return;
    this.tryLayBroodEgg('standard');
  }

  public layDroneEgg(): void {
    if (this.phase !== 'playing') return;
    this.tryLayBroodEgg('drone');
  }

  public triggerAcidSpit(): void {
    if (this.phase !== 'playing' || this.nestBuildMode) return;
    this.performAcidSpit();
  }

  private loadAppearance(): CharacterAppearance {
    try {
      const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
      if (!raw) return createDefaultAppearance();
      return sanitizeAppearance(JSON.parse(raw));
    } catch {
      return createDefaultAppearance();
    }
  }

  private saveAppearance(app: CharacterAppearance): void {
    try {
      localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(app));
    } catch {
      // ignore
    }
  }

  private loadBestiary(): BestiaryMap {
    const base = createInitialBestiaryProgress();
    try {
      const raw = localStorage.getItem(BESTIARY_STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<BestiaryMap>;
      for (const entry of BESTIARY_ENTRIES) {
        const item = parsed[entry.kind];
        if (item && typeof item.discovered === 'boolean') {
          base[entry.kind] = {
            discovered: item.discovered,
            kills: typeof item.kills === 'number' ? item.kills : 0,
            firstSeenAt: typeof item.firstSeenAt === 'number' ? item.firstSeenAt : null,
          };
        }
      }
      return base;
    } catch {
      return base;
    }
  }

  private saveBestiary(map: BestiaryMap): void {
    try {
      localStorage.setItem(BESTIARY_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }

  private loadBestScore(): number {
    try {
      const raw = localStorage.getItem(BEST_SCORE_STORAGE_KEY);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    } catch {
      return 0;
    }
  }

  private saveBestScore(val: number): void {
    try {
      localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(Math.floor(val)));
    } catch {
      // ignore
    }
  }

  private initPools(): void {
    this.particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 3,
      color: '#ffffff',
      alpha: 1,
      life: 0,
      maxLife: 1,
      gravity: 0,
      kind: 'circle',
      rot: 0,
      vrot: 0,
    }));

    this.floatingTexts = Array.from({ length: FLOAT_TEXT_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: -28,
      text: '',
      color: '#ffffff',
      life: 0,
      maxLife: 0.85,
      scale: 1,
      elev: 34,
    }));
  }

  public setForcedWeather(weather: WeatherKind | null): void {
    this.forcedWeather = weather;
    if (weather && weather !== 'clear') {
      this.weatherKind = weather;
      this.activeWeatherVisual = weather;
      this.weatherTimer = 999;
      this.weatherIntensity = 0.85;
      this.emitHud();
    }
  }

  private clearAllSceneEntities(): void {
    this.terrainMeshes.forEach((m) => {
      this.scene.remove(m);
      m.geometry.dispose();
    });
    this.terrainMeshes.clear();

    this.clutterGroups.forEach((g) => {
      this.scene.remove(g);
      disposeObject3D(g);
    });
    this.clutterGroups.clear();

    this.propMeshes.forEach((v) => {
      this.scene.remove(v.group);
      if (v.treeHandle) v.treeHandle.dispose();
      else disposeObject3D(v.group);
    });
    this.propMeshes.clear();

    this.pickupMeshes.forEach((g) => {
      this.scene.remove(g);
      disposeObject3D(g);
    });
    this.pickupMeshes.clear();

    this.enemyMeshes.forEach((r) => {
      this.scene.remove(r.root);
      r.dispose();
    });
    this.enemyMeshes.clear();

    this.eggMeshes.forEach((g) => {
      this.scene.remove(g);
      disposeObject3D(g);
    });
    this.eggMeshes.clear();

    this.allyMeshes.forEach((a) => {
      this.scene.remove(a.group);
      disposeObject3D(a.group);
    });
    this.allyMeshes.clear();

    this.projectileMeshes.forEach((m) => {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
    this.projectileMeshes.clear();

    this.decalMeshes.forEach((m) => {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
    this.decalMeshes.clear();

    if (this.nestVisual) {
      this.scene.remove(this.nestVisual.handle.root);
      this.nestVisual.handle.dispose();
      this.nestVisual = null;
    }
    if (this.nestPreviewVisual) {
      this.scene.remove(this.nestPreviewVisual.root);
      this.nestPreviewVisual.dispose();
      this.nestPreviewVisual = null;
    }
  }

  public resetWorld(newSeed: number, targetPhase: GamePhase): void {
    this.seed = newSeed;
    this.nextEntityId = 1;
    this.elapsedSec = 0;
    this.score = 0;
    this.biomass = 0;
    this.wood = 0;
    this.evolution = createInitialEvolutionState();
    this.kills = 0;
    this.hatchlingsHatched = 0;
    this.lastDamageSource = 'Jungle Predators';
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.spawnTimer = 3.2;
    this.alertLevel = 0;
    this.hunterSquadCooldown = 18;
    this.bossSpawnTimer = 85;
    this.slashAnimTimer = 0;
    this.recentEggLayTimer = 0;
    this.chunks.clear();
    this.activeChunks = [];
    this.nest = null;
    this.nestPreview = null;
    this.nestBuildMode = false;
    this.acousticRipples = [];
    this.enemies = [];
    this.eggs = [];
    this.hatchlings = [];
    this.projectiles = [];
    this.scorchDecals = [];
    this.acidCraters = [];

    this.clearAllSceneEntities();
    this.rebuildPlayer3DRigs();

    for (let i = 0; i < this.particles.length; i++) this.particles[i].active = false;
    for (let i = 0; i < this.floatingTexts.length; i++) this.floatingTexts[i].active = false;
    for (const r of this.ripplePool) r.mesh.visible = false;

    if (this.forcedWeather && this.forcedWeather !== 'clear') {
      this.weatherKind = this.forcedWeather;
      this.activeWeatherVisual = this.forcedWeather;
      this.weatherIntensity = 0.85;
      this.weatherTimer = 999;
      this.weatherCooldown = 0;
    } else {
      this.weatherKind = 'clear';
      this.activeWeatherVisual = 'clear';
      this.weatherIntensity = 0;
      this.weatherTimer = 0;
      this.weatherCooldown = 10 + Math.random() * 6;
    }

    this.player = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      bodyAngle: 0,
      radius: 21,
      hp: 100,
      maxHp: 100,
      ghostHp: 100,
      hunger: 100,
      maxHunger: 100,
      thermal: 100,
      maxThermal: 100,
      gaitPhase: 0,
      tailPhase: 0,
      hitFlash: 0,
      invulnTimer: 0,
      slashCooldown: 0,
      slashTimer: 0,
      slashDir: 1,
      slashAngle: 0,
      isBreathing: false,
      breathTickTimer: 0,
      acidSpitCooldown: 0,
      acidSpitTimer: 0,
      eggCooldown: 0,
      roarCooldown: 0,
      squashX: 1,
      squashY: 1,
      hurtShake: 0,
      isLeaping: false,
      leapTimer: 0,
      leapCooldown: 0,
      eggLayTimer: 0,
      eggLayDuration: EGG_LAY_DURATION,
      eggLayMode: null,
      eggLaySpawned: false,
      inNest: false,
      inAltar: false,
      inAcid: false,
      netSlowTimer: 0,
      elev: 0,
      velZ: 0,
      pitch: -0.06,
      onGround: true,
      isSprinting: false,
      isClimbing: false,
    };

    this.ensureChunksAround(0, 0);
    this.spawnEnemyAtRing(480, 'stalker');
    this.spawnEnemyAtRing(560, 'stalker');

    this.setPhase(targetPhase);
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.emitHud();
  }

  public startNewGame(withNewSeed = false): void {
    this.audio.unlock();
    const nextSeed = withNewSeed ? Math.floor(100000 + Math.random() * 899999) : this.seed;
    this.clearInputState();
    this.resetWorld(nextSeed, 'playing');
    this.requestPointerLock();
  }

  public randomizeSeedOnTitle(): number {
    const nextSeed = Math.floor(100000 + Math.random() * 899999);
    this.resetWorld(nextSeed, this.phase === 'title' ? 'title' : 'playing');
    return nextSeed;
  }

  public setPhase(phase: GamePhase, summary?: RunSummary): void {
    this.phase = phase;
    if (typeof document !== 'undefined') {
      document.body.dataset.state = phase;
    }
    if (phase !== 'playing') {
      this.clearInputState();
      this.exitPointerLock();
    }
    this.callbacks.onPhaseChange(phase, summary);
    this.syncAmbient(0);
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.setPhase('paused');
    } else if (this.phase === 'paused') {
      this.clearInputState();
      this.setPhase('playing');
      this.requestPointerLock();
    }
  }

  public returnToTitle(): void {
    this.resetWorld(this.seed, 'title');
  }

  public toggleMute(): boolean {
    const muted = this.audio.toggleMute();
    this.emitHud();
    return muted;
  }

  public getSeed(): number {
    return this.seed;
  }

  public startLoop(): void {
    if (this.rafId !== null || this.paceTimeoutId !== null) return;
    this.lastTimestamp = performance.now();

    const scheduleNext = () => {
      if (this.phase === 'paused' || this.modalFrozen) {
        this.rafId = null;
        this.paceTimeoutId = window.setTimeout(() => {
          this.paceTimeoutId = null;
          this.rafId = requestAnimationFrame(tick);
        }, 120);
        return;
      }

      if (this.isSoftwareGl) {
        const gl = this.renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
              this.paceTimeoutId = window.setTimeout(poll, 16);
              return;
            }
            if (sync) gl.deleteSync(sync);
            this.paceTimeoutId = window.setTimeout(() => {
              this.paceTimeoutId = null;
              this.rafId = requestAnimationFrame(tick);
            }, 32);
          };
          this.rafId = null;
          poll();
          return;
        }
      }

      this.rafId = requestAnimationFrame(tick);
    };

    const tick = (now: number) => {
      const rawDt = Math.max(0, (now - this.lastTimestamp) / 1000);
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);
      if (!(this.phase === 'paused' || this.modalFrozen)) {
        this.update(dt);
        this.render();
      }
      scheduleNext();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.paceTimeoutId !== null) {
      clearTimeout(this.paceTimeoutId);
      this.paceTimeoutId = null;
    }
    this.detachEvents();
    this.resizeObserver?.disconnect();
    this.exitPointerLock();
    this.clearAllSceneEntities();
    if (this.thirdPersonRig) this.thirdPersonRig.dispose();
    if (this.fpRig) this.fpRig.dispose();
    this.particleInstanced.geometry.dispose();
    (this.particleInstanced.material as THREE.Material).dispose();
    this.sporePoints.geometry.dispose();
    this.sporeMat.dispose();
    this.slashArcMesh.geometry.dispose();
    this.slashArcMat.dispose();
    this.ripplePool.forEach((r, idx) => {
      if (idx === 0) r.mesh.geometry.dispose();
      r.mat.dispose();
    });
    this.groundTextures.dispose();
    this.groundMat.dispose();
    this.textures.dispose();
    this.pmremEnvTex?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    this.audio.dispose();
  }

  private syncAmbient(dt: number): void {
    const biomeId = getBiomeAt(this.player.x, this.player.y, this.seed);
    this.audio.updateAmbient(dt, {
      biomeId,
      weatherKind: this.activeWeatherVisual,
      weatherIntensity: this.weatherIntensity,
      phase: this.phase,
      modalFrozen: this.modalFrozen,
    });
  }

  public clearInputState(): void {
    this.keysHeld.clear();
    this.justPressed.clear();
    this.mouseLeftHeld = false;
    this.mouseRightHeld = false;
    this.mouseLeftBuffered = 0;
    this.isDraggingLook = false;
    if (this.player) {
      this.player.isBreathing = false;
      this.player.isSprinting = false;
    }
  }

  private updateCanvasSize(): void {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || window.innerWidth));
    const h = Math.max(240, Math.floor(rect.height || window.innerHeight));
    this.viewW = w;
    this.viewH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      if (this.phase === 'playing') {
        e.preventDefault();
      }
    }

    if (this.modalFrozen) return;
    this.audio.unlock();

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startNewGame(false);
      }
      return;
    }

    if (code === 'KeyV' && this.phase === 'playing') {
      e.preventDefault();
      this.toggleViewMode();
      return;
    }

    if (code === 'Escape' && this.phase === 'playing' && this.nestBuildMode) {
      e.preventDefault();
      this.nestBuildMode = false;
      this.nestPreview = null;
      this.emitHud();
      return;
    }

    if (code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        e.preventDefault();
        this.togglePause();
        return;
      }
    }

    if (code === 'Escape' && this.phase === 'paused') {
      e.preventDefault();
      this.togglePause();
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'KeyR' && (this.phase === 'paused' || this.phase === 'gameover')) {
      e.preventDefault();
      this.startNewGame(false);
      return;
    }
    if (code === 'KeyR' && e.shiftKey && this.phase === 'playing') {
      e.preventDefault();
      this.startNewGame(false);
      return;
    }

    if (this.phase !== 'playing') return;

    if (!this.keysHeld.has(code)) {
      this.justPressed.add(code);
    }
    this.keysHeld.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.phase !== 'playing' || this.modalFrozen) return;
    if (this.pointerLocked) {
      this.player.angle = normalizeAngle(this.player.angle + e.movementX * 0.0024);
      this.player.pitch = clamp(this.player.pitch - e.movementY * 0.0021, -1.25, 1.25);
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.player.angle = normalizeAngle(this.player.angle + dx * 0.0045);
      this.player.pitch = clamp(this.player.pitch - dy * 0.004, -1.25, 1.25);
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (this.phase !== 'playing' || this.modalFrozen) return;

    if (!this.pointerLocked) {
      this.requestPointerLock();
      this.isDraggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    }

    if (this.nestBuildMode) {
      if (e.button === 0) {
        this.confirmNestPlacement();
      } else if (e.button === 2) {
        this.nestBuildMode = false;
        this.nestPreview = null;
        this.emitHud();
      }
      return;
    }

    if (e.button === 0) {
      this.mouseLeftHeld = true;
      this.mouseLeftBuffered = 0.14;
    } else if (e.button === 2) {
      this.mouseRightHeld = true;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.button === 0) this.mouseLeftHeld = false;
    if (e.button === 2) this.mouseRightHeld = false;
    this.isDraggingLook = false;
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onWindowBlur = () => {
    this.clearInputState();
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.clearInputState();
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = () => {
    this.contextLost = false;
  };

  private attachEvents(): void {
    const canvas = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);

    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);

    this.resizeObserver = new ResizeObserver(() => this.updateCanvasSize());
    this.resizeObserver.observe(this.container);
  }

  private detachEvents(): void {
    const canvas = this.renderer.domElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);

    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
  }

  private ensureChunksAround(wx: number, wy: number): void {
    const pcx = Math.floor(wx / CHUNK_SIZE);
    const pcy = Math.floor(wy / CHUNK_SIZE);
    const active: WorldChunk[] = [];
    const activeKeys = new Set<string>();

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = pcx + dx;
        const cy = pcy + dy;
        const key = `${cx},${cy}`;
        activeKeys.add(key);
        let chunk = this.chunks.get(key);
        if (!chunk) {
          chunk = generateChunk(cx, cy, this.seed, () => this.nextEntityId++);
          this.chunks.set(key, chunk);
        }
        active.push(chunk);

        if (!this.terrainMeshes.has(key)) {
          const mesh = buildTerrainChunkMesh(cx, cy, this.seed, this.groundMat, this.acidCraters);
          this.scene.add(mesh);
          this.terrainMeshes.set(key, mesh);
        }

        if (!this.clutterGroups.has(key)) {
          const clutter = buildChunkClutter3D(
            cx,
            cy,
            this.seed,
            chunk.props,
            this.groundTextures,
            this.textures.foliage,
            this.textures.foliageRough,
            this.textures.bark,
            this.textures.barkBump,
            this.textures.rockBump,
            this.textures.rockRough,
            this.isSoftwareGl
          );
          this.scene.add(clutter);
          this.clutterGroups.set(key, clutter);
        }
      }
    }

    // Remove far terrain chunk & clutter meshes to bound GPU memory
    for (const [key, mesh] of this.terrainMeshes.entries()) {
      if (!activeKeys.has(key)) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        this.terrainMeshes.delete(key);
      }
    }
    for (const [key, clutter] of this.clutterGroups.entries()) {
      if (!activeKeys.has(key)) {
        this.scene.remove(clutter);
        disposeObject3D(clutter);
        this.clutterGroups.delete(key);
      }
    }

    this.activeChunks = active;
  }

  private getGroundHeight2D(wx: number, wy: number): number {
    const base = getTerrainHeight2D(wx, wy, this.seed);
    return this.acidCraters.length > 0 ? base - getCraterOffset2D(wx, wy, this.acidCraters) : base;
  }

  private getGroundHeightMeters(wx: number, wy: number): number {
    return this.getGroundHeight2D(wx, wy) * WORLD_SCALE;
  }

  private raycastTerrainHeightMeters = (wxM: number, wzM: number): number => {
    const wx2D = wxM / WORLD_SCALE;
    const wy2D = wzM / WORLD_SCALE;
    const cx = Math.floor(wx2D / CHUNK_SIZE);
    const cy = Math.floor(wy2D / CHUNK_SIZE);
    const chunkMesh = this.terrainMeshes.get(`${cx},${cy}`);
    if (chunkMesh) {
      _rayOrigin.set(wxM, 60, wzM);
      _raycaster.set(_rayOrigin, _rayDown);
      const hits = _raycaster.intersectObject(chunkMesh, false);
      if (hits.length > 0) {
        return hits[0].point.y;
      }
    }
    return this.getGroundHeightMeters(wx2D, wy2D);
  };

  private update(dt: number): void {
    this.lastRenderDt = dt;
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);

    if (this.phase === 'title') {
      this.player.tailPhase += dt * 2.4;
      this.player.angle = Math.sin(this.time * 0.45) * 0.25 - 0.15;
      this.player.bodyAngle = lerpAngle(this.player.bodyAngle, this.player.angle, dt * 2);
      this.spawnAmbientLeaf(dt);
      this.updateParticles(dt);
      this.syncAmbient(dt);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      if (this.phase === 'gameover') {
        this.updateParticles(dt);
        this.updateFloatingTexts(dt);
      }
      this.justPressed.clear();
      return;
    }

    this.player.hitFlash = Math.max(0, this.player.hitFlash - dt);
    this.player.ghostHp = lerp(this.player.ghostHp, this.player.hp, Math.min(1, dt * 3.5));
    this.slashAnimTimer = Math.max(0, this.slashAnimTimer - dt);

    for (const chunk of this.activeChunks) {
      for (const prop of chunk.props) {
        if (prop.hitFlash > 0) prop.hitFlash = Math.max(0, prop.hitFlash - dt);
      }
    }
    for (const en of this.enemies) {
      if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.justPressed.clear();
      return;
    }

    this.elapsedSec += dt;
    this.updateAcousticRipples(dt);
    this.updateProps(dt);
    this.updateNest(dt);
    this.updatePlayer(dt);
    this.ensureChunksAround(this.player.x, this.player.y);
    this.updateEggsAndHatchlings(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateScorchDecals(dt);
    this.updatePickups(dt);
    this.updateWeather(dt);
    this.syncAmbient(dt);
    this.spawnAmbientLeaf(dt);
    this.manageEnemySpawning(dt);

    if (this.player.hp <= 0) {
      this.triggerGameOver();
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.14) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }

    this.overlaySyncTimer += dt;
    if (this.overlaySyncTimer >= 0.033) {
      this.overlaySyncTimer = 0;
      this.emitOverlay();
    }

    this.justPressed.clear();
  }

  private emitAcousticRipple(
    x: number,
    y: number,
    maxRadius: number,
    loudness: number,
    color: string,
    isRoar = false,
    dirAngle?: number
  ): void {
    if (this.acousticRipples.length >= 28) {
      this.acousticRipples.shift();
    }
    this.acousticRipples.push({
      id: this.nextEntityId++,
      x,
      y,
      radius: 8,
      maxRadius,
      loudness,
      life: isRoar ? 0.95 : 0.7,
      maxLife: isRoar ? 0.95 : 0.7,
      color,
      isRoar,
      dirAngle,
    });
  }

  private updateAcousticRipples(dt: number): void {
    for (let i = this.acousticRipples.length - 1; i >= 0; i--) {
      const rp = this.acousticRipples[i];
      rp.life -= dt;
      if (rp.life <= 0) {
        this.acousticRipples.splice(i, 1);
        continue;
      }
      const prog = 1 - rp.life / rp.maxLife;
      rp.radius = 8 + (rp.maxRadius - 8) * prog;
    }
  }

  private updateNestPreview(): void {
    const p = this.player;
    const reach = clamp(120 - p.pitch * 45, 75, 185);
    const tx = p.x + Math.cos(p.angle) * reach;
    const ty = p.y + Math.sin(p.angle) * reach;
    const props = this.activeChunks.flatMap((c) => c.props);
    this.nestPreview = evaluateNestSite(tx, ty, props, true);
  }

  private updateProps(dt: number): void {
    for (const chunk of this.activeChunks) {
      for (let i = chunk.props.length - 1; i >= 0; i--) {
        const prop = chunk.props[i];
        if (prop.shakeTimer && prop.shakeTimer > 0) {
          prop.shakeTimer = Math.max(0, prop.shakeTimer - dt);
        }
        if (prop.kind === 'tree' && prop.isStump && prop.fallProgress !== undefined && prop.fallProgress < 1) {
          prop.fallProgress = Math.min(1, prop.fallProgress + dt * 1.55);
        }
        if (prop.kind === 'tree' && !prop.isStump && prop.burningTimer && prop.burningTimer > 0) {
          prop.burningTimer = Math.max(0, prop.burningTimer - dt);
          prop.burnTickTimer = (prop.burnTickTimer ?? 0.35) - dt;

          if (Math.random() < dt * 12) {
            const a = Math.random() * Math.PI * 2;
            const rr = prop.radius * (0.35 + Math.random() * 0.85);
            this.spawnParticle({
              x: prop.x + Math.cos(a) * rr,
              y: prop.y + Math.sin(a) * rr,
              z: 22 + Math.random() * 34,
              vx: (Math.random() - 0.5) * 28,
              vy: (Math.random() - 0.5) * 28,
              vz: 48 + Math.random() * 32,
              size: 4.5 + Math.random() * 4,
              color: Math.random() < 0.45 ? '#fb923c' : '#fde047',
              alpha: 0.9,
              maxLife: 0.45,
              gravity: -15,
              kind: 'circle',
            });
          }

          if (prop.burnTickTimer <= 0) {
            prop.burnTickTimer = 0.5;
            for (const en of this.enemies) {
              if (en.aiState === 'ko') continue;
              if (Math.hypot(en.x - prop.x, en.y - prop.y) <= prop.radius + 75 + en.radius) {
                const ka = Math.atan2(en.y - prop.y, en.x - prop.x);
                this.damageEnemy(en, 8, ka, 25, true, 'thermal');
              }
            }
            this.damageProp(chunk, i, 8, true);
          }
        }
      }
    }
  }

  private updateNest(dt: number): void {
    if (this.nestBuildMode) {
      this.updateNestPreview();
    } else {
      this.nestPreview = null;
    }

    const p = this.player;
    const n = this.nest;
    if (!n) {
      p.inNest = false;
      return;
    }

    const dist = Math.hypot(p.x - n.x, p.y - n.y);
    const inside = dist <= n.radius - 6;
    n.playerInside = inside;
    p.inNest = inside;
    n.scentAlertOutside = Math.max(0, n.scentAlertOutside - dt);

    const targetAlpha = inside ? 0.12 : 0.62;
    n.canopyAlpha = lerp(n.canopyAlpha, targetAlpha, Math.min(1, dt * 6));

    if (inside) {
      this.alertLevel = Math.max(0, this.alertLevel - dt * 2.5);
      const nearVent = Math.hypot(p.x - n.vent.x, p.y - n.vent.y) <= n.vent.radius + 45;
      const ventBonus = nearVent ? 38 : 20;
      p.thermal = clamp(p.thermal + ventBonus * dt, 0, p.maxThermal);
      if (nearVent && p.hp < p.maxHp) {
        this.ventHealTick += dt;
        if (this.ventHealTick >= 0.5) {
          this.ventHealTick = 0;
          p.hp = clamp(p.hp + 2, 0, p.maxHp);
        }
      }
    } else if (p.hunger < p.maxHunger * 0.15 && n.larder.foodBank >= 1) {
      const drawn = Math.min(25, n.larder.foodBank);
      n.larder.foodBank -= drawn;
      p.hunger = clamp(p.hunger + drawn, 0, p.maxHunger);
      this.audio.playEat();
      this.spawnFloatingText(p.x, p.y, `+${Math.round(drawn)} Larder Ration`, '#6ee7b7', 1.05, '🍖', 'heal');
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.slashCooldown = Math.max(0, p.slashCooldown - dt);
    p.slashTimer = Math.max(0, p.slashTimer - dt);
    p.acidSpitCooldown = Math.max(0, p.acidSpitCooldown - dt);
    p.acidSpitTimer = Math.max(0, p.acidSpitTimer - dt);
    p.eggCooldown = Math.max(0, p.eggCooldown - dt);
    p.roarCooldown = Math.max(0, p.roarCooldown - dt);
    p.leapCooldown = Math.max(0, p.leapCooldown - dt);
    p.netSlowTimer = Math.max(0, p.netSlowTimer - dt);
    this.recentEggLayTimer = Math.max(0, this.recentEggLayTimer - dt);
    this.mouseLeftBuffered = Math.max(0, this.mouseLeftBuffered - dt);

    // Check landmark zones around player
    p.inAltar = false;
    p.inAcid = false;
    for (const chunk of this.activeChunks) {
      for (const prop of chunk.props) {
        if (prop.kind === 'altar' && Math.hypot(p.x - prop.x, p.y - prop.y) <= prop.radius + 78) {
          p.inAltar = true;
        } else if (prop.kind === 'acid_pool' && Math.hypot(p.x - prop.x, p.y - prop.y) <= prop.radius + 10) {
          p.inAcid = true;
        }
      }
    }

    if (p.inAcid && p.hp < p.maxHp) {
      this.acidHealTick += dt;
      if (this.acidHealTick >= 0.45) {
        this.acidHealTick = 0;
        p.hp = clamp(p.hp + 2.5, 0, p.maxHp);
      }
    }

    // Active Glacier Leap movement
    if (p.isLeaping) {
      p.leapTimer -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const leapProg = 1 - clamp(p.leapTimer / LEAP_DURATION, 0, 1);
      p.elev = Math.sin(leapProg * Math.PI) * 58;
      p.onGround = false;
      p.gaitPhase += dt * 12;
      if (p.leapTimer <= 0) {
        p.isLeaping = false;
        p.elev = 0;
        p.onGround = true;
        this.finishGlacierLeap(matStats);
      }
      return;
    }

    // Camera-relative WASD + Arrow movement
    let forwardInput = 0;
    let strafeInput = 0;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) forwardInput += 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) forwardInput -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) strafeInput += 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) strafeInput -= 1;

    const fwdX = Math.cos(p.angle);
    const fwdY = Math.sin(p.angle);
    const rightX = -Math.sin(p.angle);
    const rightY = Math.cos(p.angle);

    let ix = fwdX * forwardInput + rightX * strafeInput;
    let iy = fwdY * forwardInput + rightY * strafeInput;

    const isMoving = Math.hypot(ix, iy) > 0.01;
    if (isMoving) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
    }

    if (p.eggLayTimer > 0) {
      p.eggLayTimer = Math.max(0, p.eggLayTimer - dt);
      const layProgress = 1 - p.eggLayTimer / Math.max(0.01, p.eggLayDuration);
      if (layProgress >= 0.72 && !p.eggLaySpawned) {
        p.eggLaySpawned = true;
        this.spawnEggFromRearAbdomen(p.eggLayMode ?? 'drone');
      }
      if (p.eggLayTimer <= 0) {
        p.eggLayMode = null;
      }
    }

    p.isSprinting = isMoving && p.eggLayTimer <= 0 && (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight'));
    const weatherMods = getWeatherModifiers(this.activeWeatherVisual, this.weatherIntensity);
    const sprintMult = p.isSprinting ? 1.38 : 1.0;
    const baseSpeed = (p.isBreathing ? 210 : 275) * matStats.moveSpeedMultiplier * sprintMult;
    const netFactor = p.netSlowTimer > 0 ? 0.52 : 1.0;
    const layBraceFactor = p.eggLayTimer > 0 ? 0.35 : 1.0;
    const moveSpeed = baseSpeed * weatherMods.moveSpeedMultiplier * netFactor * layBraceFactor;

    p.vx = lerp(p.vx, ix * moveSpeed, Math.min(1, dt * 14));
    p.vy = lerp(p.vy, iy * moveSpeed, Math.min(1, dt * 14));

    const prevX = p.x;
    const prevY = p.y;
    const prevGround = this.getGroundHeight2D(prevX, prevY);

    let nextX = p.x + p.vx * dt;
    let nextY = p.y + p.vy * dt;
    const stepDist = Math.hypot(nextX - prevX, nextY - prevY);
    const nextGround = this.getGroundHeight2D(nextX, nextY);
    const upSlope = stepDist > 0.05 ? (nextGround - prevGround) / stepDist : 0;

    // Steep rocky cliff climbing requires Shift (Sprint/Climb) or airborne jump!
    if (upSlope > 0.48 && !p.isSprinting && p.elev <= 4) {
      nextX = prevX;
      nextY = prevY;
      p.vx *= 0.25;
      p.vy *= 0.25;
      p.isClimbing = false;
    } else {
      p.isClimbing = p.isSprinting && upSlope > 0.32;
    }

    p.x = nextX;
    p.y = nextY;

    // Vertical Jump & Gravity physics
    if (this.justPressed.has('Space')) {
      if (matStats.leapUnlocked && p.leapCooldown <= 0 && (p.isSprinting || isMoving) && this.keysHeld.has('ShiftLeft')) {
        this.tryPerformLeap();
      } else if (p.onGround) {
        p.velZ = 190;
        p.onGround = false;
        p.elev = Math.max(p.elev, 1);
      }
    }

    if (!p.onGround || p.elev > 0) {
      p.velZ -= 490 * dt;
      p.elev += p.velZ * dt;
      if (p.elev <= 0) {
        p.elev = 0;
        p.velZ = 0;
        p.onGround = true;
      }
    }

    // Obstacle & Nest wall collision resolution
    for (const chunk of this.activeChunks) {
      for (const prop of chunk.props) {
        if (!prop.solid) continue;
        const res = resolveCircleObstaclePush(p.x, p.y, p.radius, prop.x, prop.y, prop.radius);
        if (res.collided) {
          p.x = res.x;
          p.y = res.y;
        }
      }
    }
    if (this.nest) {
      for (const w of this.nest.walls) {
        const res = resolveCircleObstaclePush(p.x, p.y, p.radius, w.x, w.y, w.radius);
        if (res.collided) {
          p.x = res.x;
          p.y = res.y;
        }
      }
    }

    const speed = Math.hypot(p.vx, p.vy);
    p.gaitPhase += (speed * dt) / 14;
    p.tailPhase += dt * (2.6 + speed * 0.018);

    // Emit acoustic ripples on footsteps (louder when sprinting, silent if Stalker-Arachnid)
    if (speed > 80 && p.onGround && !matStats.silentMovement) {
      this.stepRippleTimer -= dt;
      if (this.stepRippleTimer <= 0) {
        this.stepRippleTimer = p.isSprinting ? 0.28 : 0.44;
        const rad = (p.isSprinting ? 185 : 120) * matStats.noiseMultiplier;
        const loud = p.isSprinting ? 52 : 30;
        this.emitAcousticRipple(p.x, p.y, rad, loud, p.isSprinting ? '#cbd5e1' : '#94a3b8');
      }
    }

    if (isMoving) {
      const moveAngle = Math.atan2(iy, ix);
      p.bodyAngle = lerpAngle(p.bodyAngle, moveAngle, Math.min(1, dt * 10));
    } else {
      p.bodyAngle = lerpAngle(p.bodyAngle, p.angle, Math.min(1, dt * 6));
    }

    // Thermal Breath (RMB or KeyT backup)
    const wantBreath = !this.nestBuildMode && (this.mouseRightHeld || this.keysHeld.has('KeyT'));
    const canStartBreath = p.thermal > 8;
    p.isBreathing = wantBreath && (p.isBreathing ? p.thermal > 0.5 : canStartBreath);

    // Survival metabolism step
    const prevHp = p.hp;
    const surv = stepSurvivalResources({
      hp: p.hp,
      maxHp: p.maxHp,
      hunger: p.hunger,
      maxHunger: p.maxHunger,
      thermal: p.thermal,
      maxThermal: p.maxThermal,
      isMoving: speed > 25,
      isBreathing: p.isBreathing,
      dt,
    });
    p.hp = surv.hp;
    p.hunger = surv.hunger;
    p.thermal = surv.thermal;
    p.isBreathing = surv.isBreathing;
    if (!p.isBreathing && p.inAltar) {
      p.thermal = clamp(p.thermal + 22 * dt, 0, p.maxThermal);
    }
    if (surv.starving && p.hp < prevHp) {
      this.lastDamageSource = 'Starvation';
    }

    // B = Toggle Nest Scouting Ring / Confirm Placement
    if (this.justPressed.has('KeyB')) {
      if (this.nestBuildMode) {
        this.confirmNestPlacement();
      } else {
        this.toggleNestBuildMode();
      }
    } else if (this.justPressed.has('Enter') && this.nestBuildMode) {
      this.confirmNestPlacement();
    }

    // Glacier Leap (Q)
    if (this.justPressed.has('KeyQ')) {
      this.tryPerformLeap();
    }

    // Claw Slash (Left Click)
    if (!this.nestBuildMode && (this.mouseLeftBuffered > 0 || this.mouseLeftHeld) && p.slashCooldown <= 0) {
      this.mouseLeftBuffered = 0;
      this.performMeleeSlash();
    }

    // Thermal Breath cone damage & 3D jaw eruption
    if (p.isBreathing) {
      this.audio.playThermalPulse(this.time);
      this.emitThermalParticles(dt);
      p.breathTickTimer += dt;
      if (p.breathTickTimer >= 0.11) {
        p.breathTickTimer = 0;
        this.applyThermalBreathTick();
      }
      if (this.nest && Math.hypot(p.x - this.nest.x, p.y - this.nest.y) < this.nest.radius + 95) {
        this.nest.scentAlertOutside = 10;
      }
    }

    if (this.justPressed.has('KeyE')) {
      this.tryLayBroodEgg('standard');
    } else if (this.justPressed.has('KeyF')) {
      this.tryLayBroodEgg('drone');
    }

    if (!this.nestBuildMode && this.justPressed.has('KeyX')) {
      this.performAcidSpit();
    }

    if (this.justPressed.has('KeyR')) {
      this.performRoar();
    }

    if (this.justPressed.has('KeyN')) {
      this.depositToLarder();
    }
    if (this.justPressed.has('KeyH')) {
      this.reinforceNest();
    }
  }

  private tryPerformLeap(): void {
    const p = this.player;
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    if (!matStats.leapUnlocked || p.leapCooldown > 0 || p.isLeaping) return;

    p.isLeaping = true;
    p.leapTimer = LEAP_DURATION;
    p.leapCooldown = LEAP_COOLDOWN;
    p.invulnTimer = Math.max(p.invulnTimer, LEAP_DURATION + 0.12);
    const leapAngle = p.angle;
    const spd = LEAP_DISTANCE / LEAP_DURATION;
    p.vx = Math.cos(leapAngle) * spd;
    p.vy = Math.sin(leapAngle) * spd;
    p.bodyAngle = leapAngle;
    this.audio.playLeap();
  }

  private finishGlacierLeap(matStats: ReturnType<typeof computeMatriarchStats>): void {
    const p = this.player;
    p.vx *= 0.3;
    p.vy *= 0.3;
    this.audio.playPounceLand();
    this.trauma = Math.min(1, this.trauma + 0.38);
    this.emitAcousticRipple(p.x, p.y, 340, 82, '#67e8f9');

    const pounceDmg = Math.round(28 * matStats.leapDamageMultiplier);
    for (const en of this.enemies) {
      if (en.aiState === 'ko') continue;
      if (Math.hypot(en.x - p.x, en.y - p.y) <= LEAP_AOE_RADIUS + en.radius) {
        en.stunTimer = Math.max(en.stunTimer, matStats.leapStunSec);
        const ka = Math.atan2(en.y - p.y, en.x - p.x);
        this.damageEnemy(en, pounceDmg, ka, 280, false, 'pounce');
      }
    }
  }

  private performRoar(): void {
    const p = this.player;
    if (p.roarCooldown > 0) return;
    p.roarCooldown = ROAR_COOLDOWN;
    this.trauma = Math.min(1, this.trauma + 0.22);
    this.audio.playRoar();

    this.emitAcousticRipple(p.x, p.y, 560, 100, '#38bdf8', true, p.angle);
    this.spawnFloatingText(p.x, p.y, 'ROAR!', '#38bdf8', 1.25, '🔊', 'alert');

    const summonX = p.x + Math.cos(p.angle) * 230;
    const summonY = p.y + Math.sin(p.angle) * 230;

    for (const h of this.hatchlings) {
      if (h.variant !== 'drone') continue;
      if (Math.hypot(h.x - p.x, h.y - p.y) <= 680) {
        h.soundTargetX = summonX;
        h.soundTargetY = summonY;
        h.soundTargetTimer = 5.5;
      }
    }

    for (const en of this.enemies) {
      if (en.aiState === 'ko') continue;
      if (isTargetInCone(p.x, p.y, p.angle, 210, 0.72, en.x, en.y, en.radius)) {
        en.stunTimer = Math.max(en.stunTimer, 0.65);
        en.vx += Math.cos(p.angle) * 140;
        en.vy += Math.sin(p.angle) * 140;
      }
    }
    this.emitHud();
  }

  private performMeleeSlash(): void {
    const p = this.player;
    p.slashCooldown = SLASH_COOLDOWN;
    p.slashTimer = 0.18;
    p.slashDir = p.slashDir === 1 ? -1 : 1;
    p.slashAngle = p.angle;
    this.slashAnimTimer = 0.18;
    this.slashAnimDir = p.slashDir;

    p.vx += Math.cos(p.angle) * 115;
    p.vy += Math.sin(p.angle) * 115;

    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    const slashRange = matStats.slashRangeTotal;

    this.audio.playSlash();
    if (!matStats.silentMovement) {
      this.emitAcousticRipple(p.x, p.y, 240 * matStats.noiseMultiplier, 68, '#67e8f9');
    }

    let hitAny = false;
    let heavyHit = false;

    for (const en of this.enemies) {
      if (en.aiState === 'ko') continue;
      if (isTargetInCone(p.x, p.y, p.angle, slashRange, SLASH_ARC_RAD * 0.5, en.x, en.y, en.radius)) {
        const dmg = Math.round((32 + matStats.slashDamageBonus) * (1 - en.armor * 0.55));
        this.damageEnemy(en, dmg, p.angle, 300, false, 'claw');
        hitAny = true;
        if (en.hp <= 0) heavyHit = true;
      }
    }

    for (const chunk of this.activeChunks) {
      for (let i = chunk.props.length - 1; i >= 0; i--) {
        const prop = chunk.props[i];
        if (!prop.destructible) continue;
        if (isTargetInCone(p.x, p.y, p.angle, slashRange, SLASH_ARC_RAD * 0.5, prop.x, prop.y, prop.radius)) {
          const woodDmg = matStats.instantWoodDestruction
            ? prop.hp + 10
            : 24 + Math.round(matStats.slashDamageBonus * 0.5);
          this.damageProp(chunk, i, woodDmg);
          hitAny = true;
        }
      }
    }

    if (hitAny) {
      this.hitstopTimer = heavyHit ? 0.065 : 0.036;
      this.trauma = Math.min(1, this.trauma + (heavyHit ? 0.42 : 0.22));
    }
  }

  private emitThermalParticles(dt: number): void {
    const p = this.player;
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    const halfAngle = THERMAL_HALF_ANGLE * matStats.thermalConeMultiplier;
    const count = Math.min(3, Math.max(1, Math.round(dt * 80)));
    const ox = p.x + Math.cos(p.angle) * 20;
    const oy = p.y + Math.sin(p.angle) * 20;
    const oz = 24 + p.elev;
    for (let i = 0; i < count; i++) {
      const a = p.angle + (Math.random() * 2 - 1) * halfAngle * 0.85;
      const pitchSpread = p.pitch + (Math.random() - 0.5) * 0.16;
      const spd = 290 + Math.random() * 210;
      const isAcid = Math.random() < 0.36;
      this.spawnParticle({
        x: ox,
        y: oy,
        z: oz,
        vx: Math.cos(a) * spd * Math.cos(pitchSpread),
        vy: Math.sin(a) * spd * Math.cos(pitchSpread),
        vz: Math.sin(pitchSpread) * spd * 0.7 + 14,
        size: 5 + Math.random() * 5,
        color: isAcid ? '#a3e635' : Math.random() < 0.5 ? '#fb923c' : '#fde047',
        alpha: 0.95,
        maxLife: 0.36 + Math.random() * 0.18,
        gravity: 25,
        kind: 'circle',
      });
    }
  }

  private applyThermalBreathTick(): void {
    const p = this.player;
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    const range = matStats.thermalRangeTotal;
    const halfAngle = THERMAL_HALF_ANGLE * matStats.thermalConeMultiplier;
    const ox = p.x + Math.cos(p.angle) * 20;
    const oy = p.y + Math.sin(p.angle) * 20;

    if (Math.random() < 0.35) {
      this.emitAcousticRipple(ox, oy, 220, 52, '#fb923c');
    }

    if (this.scorchDecals.length < 40 && Math.random() < Math.max(0.55, matStats.puddleChance)) {
      const dist = 95 + Math.random() * (range * 0.55);
      const a = p.angle + (Math.random() - 0.5) * halfAngle;
      this.scorchDecals.push({
        id: this.nextEntityId++,
        x: ox + Math.cos(a) * dist,
        y: oy + Math.sin(a) * dist,
        radius: 26 + Math.random() * 14 + (p.inAcid ? 8 : 0),
        life: 3.4,
        maxLife: 3.4,
        tickTimer: 0.15,
        kind: p.inAcid ? 'acid' : 'thermal',
      });
    }

    const thermalTickDmg = Math.round(9 * matStats.thermalDamageMultiplier * (p.inAcid ? 1.25 : 1));
    for (const en of this.enemies) {
      if (en.aiState === 'ko') continue;
      if (isTargetInCone(ox, oy, p.angle, range, halfAngle, en.x, en.y, en.radius)) {
        en.armor = Math.max(0, en.armor - 0.12);
        en.burnTimer = 2.6;
        this.damageEnemy(en, thermalTickDmg, p.angle, 65, true, 'thermal');
      }
    }

    for (const chunk of this.activeChunks) {
      for (let i = chunk.props.length - 1; i >= 0; i--) {
        const prop = chunk.props[i];
        if (!prop.destructible) continue;
        if (isTargetInCone(ox, oy, p.angle, range, halfAngle, prop.x, prop.y, prop.radius)) {
          if (prop.kind === 'tree' && !prop.isStump) {
            prop.burningTimer = 5.0;
            if (prop.burnTickTimer === undefined || prop.burnTickTimer <= 0) {
              prop.burnTickTimer = 0.35;
            }
          }
          const woodDmg = matStats.instantWoodDestruction ? prop.hp + 10 : 9;
          this.damageProp(chunk, i, woodDmg, true);
        }
      }
    }
  }

  private performAcidSpit(): void {
    const p = this.player;
    if (p.acidSpitCooldown > 0) return;

    p.acidSpitCooldown = ACID_SPIT_COOLDOWN;
    p.acidSpitTimer = 0.34;
    this.audio.playAcidSpit();
    this.trauma = Math.min(1, this.trauma + 0.14);

    const cosP = Math.cos(p.pitch);
    const sinP = Math.sin(p.pitch);
    const fwdX = Math.cos(p.angle);
    const fwdY = Math.sin(p.angle);
    const mouthX = p.x + fwdX * 26;
    const mouthY = p.y + fwdY * 26;
    const mouthZ = 24 + p.elev;

    this.projectiles.push({
      id: this.nextEntityId++,
      x: mouthX,
      y: mouthY,
      z: mouthZ,
      vx: fwdX * cosP * ACID_SPIT_SPEED,
      vy: fwdY * cosP * ACID_SPIT_SPEED,
      vz: sinP * ACID_SPIT_SPEED + 45,
      gravity: 340,
      radius: 10,
      damage: ACID_SPIT_DIRECT_DAMAGE,
      life: 1.5,
      maxLife: 1.5,
      kind: 'player_acid',
      fromEnemy: false,
    });

    for (let i = 0; i < 10; i++) {
      const a = p.angle + (Math.random() - 0.5) * 0.45;
      const spd = 140 + Math.random() * 140;
      this.spawnParticle({
        x: mouthX,
        y: mouthY,
        z: mouthZ,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: sinP * spd + 20 + Math.random() * 40,
        size: 4 + Math.random() * 3.5,
        color: i % 2 === 0 ? '#a3e635' : '#65a30d',
        alpha: 0.95,
        maxLife: 0.32,
        gravity: 120,
        kind: 'circle',
      });
    }

    this.emitAcousticRipple(mouthX, mouthY, 210, 48, '#a3e635');
    this.emitHud();
  }

  private detonateAcidSpit(ax: number, ay: number, directEnemy?: Enemy): void {
    this.audio.playAcidMelt();
    this.trauma = Math.min(1, this.trauma + 0.24);
    this.emitAcousticRipple(ax, ay, 240, 56, '#84cc16');

    // Bubbling caustic splash particles
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 55 + Math.random() * 165;
      this.spawnParticle({
        x: ax,
        y: ay,
        z: 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 75 + Math.random() * 95,
        size: 4.5 + Math.random() * 4.5,
        color: i % 3 === 0 ? '#d9f99d' : i % 2 === 0 ? '#a3e635' : '#65a30d',
        alpha: 0.95,
        maxLife: 0.45 + Math.random() * 0.25,
        gravity: 210,
        kind: 'circle',
      });
    }

    // Persistent bubbling acid pool decal
    if (this.scorchDecals.length >= 48) {
      this.scorchDecals.shift();
    }
    this.scorchDecals.push({
      id: this.nextEntityId++,
      x: ax,
      y: ay,
      radius: 46,
      life: 4.8,
      maxLife: 4.8,
      tickTimer: 0.2,
      kind: 'acid',
    });

    // Physically crater and tint the 3D terrain mesh vertices
    const craterRadius = 68;
    const craterDepthM = 0.42;
    this.acidCraters.push({ x: ax, y: ay, radius: craterRadius, depthMeters: craterDepthM });
    if (this.acidCraters.length > 56) {
      this.acidCraters.shift();
    }
    for (const mesh of this.terrainMeshes.values()) {
      deformTerrainAcidCrater(mesh, ax, ay, craterRadius, craterDepthM);
    }

    // Melt ANY type of enemy within splash or direct impact (ignores armor + strips armor + applies DoT)
    for (const en of this.enemies) {
      if (en.aiState === 'ko') continue;
      const isDirect = directEnemy === en;
      const d = Math.hypot(en.x - ax, en.y - ay);
      if (isDirect || d <= ACID_SPIT_SPLASH_RADIUS + en.radius) {
        const dmg = isDirect ? ACID_SPIT_DIRECT_DAMAGE : ACID_SPIT_SPLASH_DAMAGE;
        this.meltEnemyWithAcid(en, dmg, Math.atan2(en.y - ay, en.x - ax));
      }
    }

    // Melt ANY world prop (trees, boulders, crates, barricades, outposts, altars, ice patches, ferns)
    for (const chunk of this.activeChunks) {
      for (let i = chunk.props.length - 1; i >= 0; i--) {
        const prop = chunk.props[i];
        if (prop.kind === 'acid_pool') continue;
        const d = Math.hypot(prop.x - ax, prop.y - ay);
        if (d <= ACID_SPIT_SPLASH_RADIUS + prop.radius) {
          const proximity = d <= prop.radius + 26 ? 1.0 : 0.68;
          this.meltWorldPropWithAcid(chunk, i, proximity);
        }
      }
    }
  }

  private meltEnemyWithAcid(en: Enemy, dmg: number, hitAngle: number): void {
    if (en.aiState === 'ko') return;
    en.armor = Math.max(0, en.armor - 0.35);
    en.acidTimer = ACID_MELT_DURATION;
    en.acidTickTimer = 0.35;
    // Direct corrosive damage bypasses armor
    this.damageEnemy(en, dmg, hitAngle, 95, false, 'acid');
  }

  private meltWorldPropWithAcid(chunk: WorldChunk, propIndex: number, intensity = 1.0): void {
    const prop = chunk.props[propIndex];
    if (!prop) return;

    prop.hitFlash = 0.12;
    const meltStep = (prop.kind === 'boulder' || prop.kind === 'altar' ? 0.52 : 0.65) * intensity;
    prop.acidMelt = clamp((prop.acidMelt ?? 0) + meltStep, 0, 1.05);

    if (prop.destructible && prop.hp > 0) {
      prop.hp -= Math.round(48 * intensity);
    }

    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 85;
      this.spawnParticle({
        x: prop.x + (Math.random() - 0.5) * prop.radius * 0.8,
        y: prop.y + (Math.random() - 0.5) * prop.radius * 0.8,
        z: 18 + Math.random() * 22,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 45 + Math.random() * 55,
        size: 4 + Math.random() * 3,
        color: i % 2 === 0 ? '#a3e635' : '#4d7c0f',
        alpha: 0.92,
        maxLife: 0.55,
        gravity: 95,
        kind: 'circle',
      });
    }

    const dissolved = (prop.acidMelt ?? 0) >= 1.0 || (prop.destructible && prop.hp <= 0);
    if (dissolved) {
      chunk.props.splice(propIndex, 1);
      const pts = prop.kind === 'altar' || prop.kind === 'outpost' ? 40 : prop.kind === 'boulder' ? 25 : 18;
      const bio = prop.kind === 'altar' || prop.kind === 'outpost' ? 10 : prop.kind === 'boulder' ? 6 : 4;
      this.score += pts;
      this.biomass += bio;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.saveBestScore(this.bestScore);
      }
      this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
      this.spawnFloatingText(prop.x, prop.y, `Melted +${bio} Bio`, '#a3e635', 1.02, '🧪', 'acid');

      if (prop.kind !== 'fern' && Math.random() < 0.72) {
        chunk.pickups.push({
          id: this.nextEntityId++,
          kind: prop.kind === 'tree' ? 'grub' : 'nutrient',
          x: prop.x,
          y: prop.y,
          radius: 12,
          hungerRestore: 20,
          hpRestore: 10,
          scoreValue: 20,
          biomassValue: 8,
          bobPhase: Math.random() * Math.PI * 2,
          ttl: 40,
        });
      }
      this.emitHud();
    } else {
      this.spawnFloatingText(prop.x, prop.y, 'Melting...', '#bef264', 0.85, '🧪', 'acid');
    }
  }

  private tryLayBroodEgg(mode: 'standard' | 'drone'): void {
    const p = this.player;
    if (p.eggLayTimer > 0) return;
    const cost = mode === 'drone' ? DRONE_EGG_HUNGER_COST : EGG_HUNGER_COST;
    if (!canLayBroodEgg(p.hunger, this.eggs.length, this.hatchlings.length, p.eggCooldown, Infinity, cost)) {
      if (p.hunger < cost + 4) {
        this.spawnFloatingText(p.x, p.y, 'Need Hunger', '#fbbf24', 0.9);
      }
      return;
    }

    // Begin 1.2-second rear-abdomen crouch-and-arch egg-laying animation
    p.hunger = clamp(p.hunger - cost, 0, p.maxHunger);
    p.eggCooldown = EGG_LAY_DURATION + 0.45;
    p.eggLayDuration = EGG_LAY_DURATION;
    p.eggLayTimer = EGG_LAY_DURATION;
    p.eggLayMode = mode;
    p.eggLaySpawned = false;
    this.audio.playEggBrace();
    this.emitHud();
  }

  private spawnEggFromRearAbdomen(mode: 'standard' | 'drone'): void {
    const p = this.player;
    const broodStats = computeBroodStats(this.evolution);
    const matStats = computeMatriarchStats(this.evolution, this.appearance);

    // Ensure rig transforms reflect the exact crouch-and-arch rear abdomen eggSocket pose
    const pxM = p.x * WORLD_SCALE;
    const pzM = p.y * WORLD_SCALE;
    const pGroundM = this.raycastTerrainHeightMeters(pxM, pzM);
    this.thirdPersonRig.root.position.set(pxM, pGroundM + p.elev * WORLD_SCALE, pzM);
    this.thirdPersonRig.root.rotation.y = -p.bodyAngle;
    this.thirdPersonRig.root.updateMatrixWorld(true);
    this.thirdPersonRig.eggSocket.getWorldPosition(_eggSocketWorld);

    const socketX = _eggSocketWorld.x / WORLD_SCALE;
    const socketY = _eggSocketWorld.z / WORLD_SCALE;
    const fwdDot = (socketX - p.x) * Math.cos(p.bodyAngle) + (socketY - p.y) * Math.sin(p.bodyAngle);
    const fallbackRear = computeRearAbdomenEggPosition(
      p.x,
      p.y,
      p.bodyAngle,
      this.appearance.torsoLength,
      this.appearance.abdomenPosture,
      matStats.scaleMultiplier,
      0
    );
    const baseEx = Number.isFinite(socketX) && fwdDot < -4 ? socketX : fallbackRear.x;
    const baseEy = Number.isFinite(socketY) && fwdDot < -4 ? socketY : fallbackRear.y;
    const rightX = -Math.sin(p.bodyAngle);
    const rightY = Math.cos(p.bodyAngle);

    const eggCountToLay = mode === 'drone' && broodStats.doubleDroneEggs ? 2 : 1;
    for (let k = 0; k < eggCountToLay; k++) {
      const spread = k === 0 ? 0 : 24;
      const ex = baseEx + rightX * spread;
      const ey = baseEy + rightY * spread;
      const variant: BroodEgg['variant'] =
        mode === 'drone'
          ? 'drone'
          : broodStats.hasSpitters && Math.random() < 0.45
            ? 'spitter'
            : 'skirmisher';

      this.eggs.push({
        id: this.nextEntityId++,
        x: ex,
        y: ey,
        radius: 13,
        age: 0,
        hatchTime: broodStats.eggHatchTime,
        pulsePhase: Math.random() * Math.PI * 2,
        variant,
      });

      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 42 + Math.random() * 62;
        this.spawnParticle({
          x: ex,
          y: ey,
          z: 6,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          vz: 38,
          size: 3.8,
          color: variant === 'drone' ? '#cffafe' : '#67e8f9',
          alpha: 0.92,
          maxLife: 0.45,
          gravity: 110,
          kind: 'circle',
        });
      }
    }

    this.recentEggLayTimer = 6.0;
    this.audio.playEggLay();
    this.emitHud();
  }

  private updateEggsAndHatchlings(dt: number): void {
    const broodStats = computeBroodStats(this.evolution);
    const n = this.nest;

    for (let i = this.eggs.length - 1; i >= 0; i--) {
      const egg = this.eggs[i];
      const inNest = n ? Math.hypot(egg.x - n.x, egg.y - n.y) <= n.radius : false;
      egg.age += dt * (inNest && n ? n.hatchMultiplier : 1.0);
      if (egg.age >= egg.hatchTime) {
        this.eggs.splice(i, 1);
        this.hatchlingsHatched += 1;
        const variant: Hatchling['variant'] = egg.variant ?? 'skirmisher';
        this.hatchlings.push({
          id: this.nextEntityId++,
          x: egg.x,
          y: egg.y,
          vx: 0,
          vy: 0,
          angle: Math.random() * Math.PI * 2,
          radius: 11 + this.evolution.broodDps * 0.9,
          hp: broodStats.maxHp,
          maxHp: broodStats.maxHp,
          gaitPhase: 0,
          attackCooldown: 0,
          biteAnim: 0,
          hitFlash: 0,
          life: broodStats.lifeSec,
          maxLife: broodStats.lifeSec,
          variant,
          spitCooldown: 0,
          matured: variant !== 'drone',
          matureAge: 0,
          soundTargetX: null,
          soundTargetY: null,
          soundTargetTimer: 0,
          elev: variant === 'drone' ? 42 : 0,
          wingPhase: Math.random() * Math.PI * 2,
          flightRoll: 0,
        });
        this.audio.playHatch();
        this.spawnFloatingText(
          egg.x,
          egg.y,
          variant === 'drone' ? 'Flying Drone Hatched!' : variant === 'spitter' ? 'Spitter Hatched!' : 'Hatched!',
          variant === 'drone' ? '#cffafe' : '#67e8f9',
          1.0
        );
        this.emitHud();
      }
    }

    for (let i = this.hatchlings.length - 1; i >= 0; i--) {
      const h = this.hatchlings[i];
      h.life -= dt;
      h.attackCooldown = Math.max(0, h.attackCooldown - dt);
      h.spitCooldown = Math.max(0, h.spitCooldown - dt);
      h.hitFlash = Math.max(0, h.hitFlash - dt);
      h.soundTargetTimer = Math.max(0, h.soundTargetTimer - dt);

      if (n && Math.hypot(h.x - n.x, h.y - n.y) <= n.radius) {
        h.hp = clamp(h.hp + 8 * dt, 0, h.maxHp);
      }

      if (h.variant === 'drone' && !h.matured) {
        h.matureAge += dt;
        if (h.matureAge >= 4.0) {
          h.matured = true;
          h.maxHp = Math.round(h.maxHp * 1.25);
          h.hp = h.maxHp;
          this.spawnFloatingText(h.x, h.y, 'Flying Drone Matured!', '#a5f3fc', 0.95);
        }
      }

      if (h.hp <= 0 || h.life <= 0) {
        this.hatchlings.splice(i, 1);
        this.emitHud();
        continue;
      }

      let tx = this.player.x + Math.cos(h.id * 1.9 + this.time) * 58;
      let ty = this.player.y + Math.sin(h.id * 1.9 + this.time) * 58;
      let speed = broodStats.followSpeed;
      let targetEnemy: Enemy | null = null;

      if (h.variant === 'drone') {
        if (h.matured) {
          let bestRipple: AcousticRipple | null = null;
          let bestLoudness = 0;
          for (const rp of this.acousticRipples) {
            const dRp = Math.hypot(rp.x - h.x, rp.y - h.y);
            if (dRp <= 540 && (rp.isRoar ? rp.loudness + 40 : rp.loudness) > bestLoudness) {
              bestLoudness = rp.isRoar ? rp.loudness + 40 : rp.loudness;
              bestRipple = rp;
            }
          }
          if (bestRipple && bestRipple.isRoar && bestRipple.dirAngle !== undefined) {
            h.soundTargetX = bestRipple.x + Math.cos(bestRipple.dirAngle) * 210;
            h.soundTargetY = bestRipple.y + Math.sin(bestRipple.dirAngle) * 210;
            h.soundTargetTimer = 4.5;
          } else if (bestRipple && h.soundTargetTimer <= 0.5) {
            h.soundTargetX = bestRipple.x;
            h.soundTargetY = bestRipple.y;
            h.soundTargetTimer = 2.6;
          }

          let bestD2 = 240 * 240;
          for (const en of this.enemies) {
            if (en.aiState === 'ko') continue;
            const d2 = (en.x - h.x) ** 2 + (en.y - h.y) ** 2;
            if (d2 < bestD2) {
              bestD2 = d2;
              targetEnemy = en;
            }
          }

          if (targetEnemy) {
            tx = targetEnemy.x;
            ty = targetEnemy.y;
            speed = broodStats.chaseSpeed * 1.24;
          } else if (h.soundTargetTimer > 0 && h.soundTargetX !== null && h.soundTargetY !== null) {
            tx = h.soundTargetX;
            ty = h.soundTargetY;
            speed = broodStats.chaseSpeed * 1.15;
          } else {
            speed = broodStats.followSpeed * 1.12;
          }
        }
      } else {
        let bestDist = 420 * 420;
        for (const en of this.enemies) {
          if (en.aiState === 'ko') continue;
          const d2 = (en.x - h.x) ** 2 + (en.y - h.y) ** 2;
          if (d2 < bestDist) {
            bestDist = d2;
            targetEnemy = en;
          }
        }
        if (targetEnemy) {
          tx = targetEnemy.x;
          ty = targetEnemy.y;
          speed = broodStats.chaseSpeed;
        }
      }

      const dx = tx - h.x;
      const dy = ty - h.y;
      const d = Math.hypot(dx, dy);

      if (h.variant === 'spitter' && targetEnemy && d <= 260 && d >= 95 && h.spitCooldown <= 0) {
        h.spitCooldown = 1.25;
        const shotA = Math.atan2(targetEnemy.y - h.y, targetEnemy.x - h.x);
        this.projectiles.push({
          id: this.nextEntityId++,
          x: h.x + Math.cos(shotA) * 10,
          y: h.y + Math.sin(shotA) * 10,
          vx: Math.cos(shotA) * 350,
          vy: Math.sin(shotA) * 350,
          radius: 5.5,
          damage: Math.round(broodStats.damage * 0.85),
          life: 1.1,
          maxLife: 1.1,
          kind: 'hatchling_acid',
          fromEnemy: false,
        });
      }

      const prevAngle = h.angle;
      if (d > (h.variant === 'spitter' && targetEnemy ? 140 : 14)) {
        h.vx = lerp(h.vx, (dx / d) * speed, Math.min(1, dt * 10));
        h.vy = lerp(h.vy, (dy / d) * speed, Math.min(1, dt * 10));
        h.angle = lerpAngle(h.angle, Math.atan2(dy, dx), Math.min(1, dt * 14));
      } else {
        h.vx *= 0.85;
        h.vy *= 0.85;
      }

      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.gaitPhase += (Math.hypot(h.vx, h.vy) * dt) / 9;

      if (h.variant === 'drone') {
        // Drones fly above ground obstacles & swoop down to strike enemies
        const diveElev = targetEnemy && d < 95 ? 20 : h.matured ? 54 : 38;
        const hoverBob = Math.sin(this.time * 3.2 + h.id) * 6;
        h.elev = lerp(h.elev ?? 42, diveElev + hoverBob, Math.min(1, dt * 6));
        h.wingPhase = (h.wingPhase ?? 0) + dt * (targetEnemy ? 24 : 16);
        const turnDelta = normalizeAngle(h.angle - prevAngle);
        h.flightRoll = lerp(h.flightRoll ?? 0, clamp(-turnDelta * 6.5, -0.55, 0.55), Math.min(1, dt * 10));
      } else if (n) {
        for (const w of n.walls) {
          const res = resolveCircleObstaclePush(h.x, h.y, h.radius, w.x, w.y, w.radius);
          if (res.collided) {
            h.x = res.x;
            h.y = res.y;
          }
        }
      }

      const biteDmg = h.variant === 'drone' ? broodStats.droneDamage : broodStats.damage;
      if (targetEnemy && d <= h.radius + targetEnemy.radius + 16 && h.attackCooldown <= 0) {
        h.attackCooldown = broodStats.attackCooldown;
        const biteAngle = Math.atan2(targetEnemy.y - h.y, targetEnemy.x - h.x);
        this.damageEnemy(targetEnemy, biteDmg, biteAngle, 95, true, 'brood');
      }
    }
  }

  private damageProp(chunk: WorldChunk, propIndex: number, dmg: number, fromThermal = false): void {
    const prop = chunk.props[propIndex];
    if (!prop.destructible || prop.isStump) return;

    prop.hp -= dmg;
    prop.hitFlash = 0.09;

    if (prop.kind === 'tree') {
      prop.shakeTimer = 0.25;
      if (!fromThermal) {
        this.audio.playSplinter();
      }
      this.emitAcousticRipple(prop.x, prop.y, 340, 84, fromThermal ? '#fb923c' : '#86efac');

      for (let i = 0; i < 7; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 90;
        this.spawnParticle({
          x: prop.x + (Math.random() - 0.5) * prop.radius,
          y: prop.y + (Math.random() - 0.5) * prop.radius,
          z: 36 + Math.random() * 26,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          vz: 24 + Math.random() * 34,
          size: 4 + Math.random() * 2.5,
          color: fromThermal ? (i % 2 === 0 ? '#fb923c' : '#fde047') : i % 2 === 0 ? '#4ade80' : '#92400e',
          alpha: 0.9,
          maxLife: 0.75,
          gravity: 55,
          kind: i % 2 === 0 ? 'leaf' : 'splinter',
        });
      }

      if (!fromThermal && prop.hp > 0 && Math.random() < 0.22) {
        const dropA = Math.random() * Math.PI * 2;
        const dropD = prop.radius + 16;
        const isGrub = Math.random() < 0.55;
        chunk.pickups.push({
          id: this.nextEntityId++,
          kind: isGrub ? 'grub' : 'fruit',
          x: prop.x + Math.cos(dropA) * dropD,
          y: prop.y + Math.sin(dropA) * dropD,
          radius: 11,
          hungerRestore: isGrub ? 18 : 26,
          hpRestore: isGrub ? 8 : 12,
          scoreValue: 18,
          biomassValue: isGrub ? 6 : 9,
          bobPhase: Math.random() * Math.PI * 2,
          ttl: 45,
        });
      }

      if (prop.hp <= 0) {
        prop.hp = 0;
        prop.isStump = true;
        prop.solid = false;
        prop.destructible = false;
        prop.burningTimer = 0;
        prop.charred = fromThermal;
        prop.fallProgress = 0;
        prop.fallAngle = this.player.angle + (Math.random() - 0.5) * 0.6;

        this.score += 20;
        this.biomass += 4;
        this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
        this.emitAcousticRipple(prop.x, prop.y, 410, 92, fromThermal ? '#f97316' : '#86efac');
        this.spawnFloatingText(prop.x, prop.y, fromThermal ? 'Charred Stump' : '+2 Wood!', fromThermal ? '#fb923c' : '#fde68a', 1.0);

        for (let i = 0; i < 12; i++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 75 + Math.random() * 130;
          this.spawnParticle({
            x: prop.x,
            y: prop.y,
            z: 22,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            vz: 80 + Math.random() * 70,
            size: 4.5 + Math.random() * 3.5,
            color: fromThermal ? '#fb923c' : i % 2 === 0 ? '#92400e' : '#4ade80',
            alpha: 1,
            maxLife: 0.6,
            gravity: 210,
            kind: i % 2 === 0 ? 'splinter' : 'leaf',
          });
        }

        if (!fromThermal) {
          for (let w = 0; w < 2; w++) {
            const wa = Math.random() * Math.PI * 2;
            const wd = prop.radius + 10 + w * 14;
            chunk.pickups.push({
              id: this.nextEntityId++,
              kind: 'wood',
              x: prop.x + Math.cos(wa) * wd,
              y: prop.y + Math.sin(wa) * wd,
              radius: 12,
              hungerRestore: 0,
              hpRestore: 0,
              scoreValue: 12,
              woodValue: 1,
              bobPhase: Math.random() * Math.PI * 2,
              ttl: -1,
            });
          }
          if (Math.random() < 0.5) {
            const fa = Math.random() * Math.PI * 2;
            const isGrub = Math.random() < 0.5;
            chunk.pickups.push({
              id: this.nextEntityId++,
              kind: isGrub ? 'grub' : 'fruit',
              x: prop.x + Math.cos(fa) * (prop.radius + 16),
              y: prop.y + Math.sin(fa) * (prop.radius + 16),
              radius: 12,
              hungerRestore: isGrub ? 20 : 28,
              hpRestore: isGrub ? 10 : 12,
              scoreValue: 22,
              biomassValue: isGrub ? 7 : 10,
              bobPhase: Math.random() * Math.PI * 2,
              ttl: 45,
            });
          }
        }
        this.emitHud();
      }
      return;
    }

    this.audio.playSplinter();
    this.emitAcousticRipple(prop.x, prop.y, 280, 74, '#fbbf24');

    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 120;
      this.spawnParticle({
        x: prop.x,
        y: prop.y,
        z: 14,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 70 + Math.random() * 70,
        size: 4 + Math.random() * 3,
        color: i % 2 === 0 ? '#b45309' : '#d97706',
        alpha: 1,
        maxLife: 0.45,
        gravity: 240,
        kind: 'splinter',
      });
    }

    if (prop.hp <= 0) {
      chunk.props.splice(propIndex, 1);
      const isOutpost = prop.kind === 'outpost';
      const pts = isOutpost ? 45 : 15;
      const bio = isOutpost ? 8 : 3;
      this.score += pts;
      this.biomass += bio;
      this.alertLevel = clamp(this.alertLevel + (isOutpost ? 16 : 4), 0, 100);
      this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
      this.spawnFloatingText(prop.x, prop.y, `+${pts} · +${bio} Bio`, '#fbbf24', 0.95);
      if (isOutpost || Math.random() < 0.65) {
        chunk.pickups.push({
          id: this.nextEntityId++,
          kind: isOutpost ? 'fruit' : 'berry',
          x: prop.x,
          y: prop.y,
          radius: 13,
          hungerRestore: isOutpost ? 28 : 18,
          hpRestore: isOutpost ? 14 : 8,
          scoreValue: isOutpost ? 30 : 15,
          biomassValue: isOutpost ? 10 : 4,
          bobPhase: Math.random() * Math.PI * 2,
          ttl: -1,
        });
      }
      this.emitHud();
    }
  }

  private damageEnemy(
    en: Enemy,
    dmg: number,
    hitAngle: number,
    knockback: number,
    quiet: boolean,
    source: FloatingText['source'] = 'claw'
  ): void {
    if (en.aiState === 'ko') return;
    en.hp -= dmg;
    en.hitFlash = 0.08;
    en.vx += Math.cos(hitAngle) * knockback;
    en.vy += Math.sin(hitAngle) * knockback;
    en.aggroState = 'combat';
    en.leashTimer = 0;
    en.disengageCooldown = 0;

    const icon =
      source === 'acid'
        ? '🧪'
        : source === 'thermal'
          ? '🔥'
          : source === 'brood'
            ? '🦷'
            : source === 'pounce'
              ? '💥'
              : source === 'reflect'
                ? '🛡️'
                : '⚔️';
    const color =
      source === 'acid'
        ? '#a3e635'
        : source === 'thermal'
          ? '#fb923c'
          : source === 'brood'
            ? '#67e8f9'
            : source === 'pounce'
              ? '#38bdf8'
              : source === 'reflect'
                ? '#c084fc'
                : '#fef08a';

    this.spawnFloatingText(
      en.x + (Math.random() - 0.5) * 16,
      en.y + (Math.random() - 0.5) * 16,
      `-${dmg}`,
      color,
      dmg >= 25 ? 1.2 : 0.98,
      icon,
      source,
      en.radius * 2.1
    );

    for (let i = 0; i < (quiet ? 4 : 9); i++) {
      const a = hitAngle + (Math.random() - 0.5) * 1.4;
      const spd = 90 + Math.random() * 160;
      this.spawnParticle({
        x: en.x,
        y: en.y,
        z: 18,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 40 + Math.random() * 60,
        size: 3.5,
        color: i % 2 === 0 ? '#fef08a' : '#f87171',
        alpha: 1,
        maxLife: 0.35,
        gravity: 160,
        kind: 'spark',
      });
    }

    if (!quiet) {
      this.audio.playHit(en.hp <= 0);
    }

    if (en.hp <= 0) {
      en.aiState = 'ko';
      en.hasToken = false;
      en.koDuration = en.kind === 'boss' ? 0.75 : 0.36;
      en.koTimer = en.koDuration;
      this.kills += 1;
      this.alertLevel = clamp(this.alertLevel + (en.kind === 'hunter' ? 14 : 6), 0, 100);
      this.bestiary = recordFaunaKill(this.bestiary, en.kind, this.elapsedSec);
      this.saveBestiary(this.bestiary);
      this.callbacks.onBestiaryChange?.(this.bestiary);
      const pts = en.kind === 'boss' ? 400 : en.kind === 'hunter' ? 140 : en.kind === 'brute' ? 120 : en.kind === 'spitter' ? 75 : 50;
      const killBio = en.kind === 'boss' ? 35 : en.kind === 'hunter' ? 14 : en.kind === 'brute' ? 10 : en.kind === 'spitter' ? 6 : 4;
      this.score += pts;
      this.biomass += killBio;
      this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.saveBestScore(this.bestScore);
      }
      this.spawnFloatingText(en.x, en.y, `+${pts} · +${killBio} Bio`, '#34d399', 1.15, undefined, undefined, en.radius * 2.4);

      const pcx = Math.floor(en.x / CHUNK_SIZE);
      const pcy = Math.floor(en.y / CHUNK_SIZE);
      const ch = this.chunks.get(`${pcx},${pcy}`) || this.activeChunks[0];
      if (ch) {
        if (en.kind === 'boss') {
          ch.pickups.push({
            id: this.nextEntityId++,
            kind: 'apex_core',
            x: en.x,
            y: en.y,
            radius: 17,
            hungerRestore: 45,
            hpRestore: 35,
            scoreValue: 150,
            biomassValue: 75,
            bobPhase: 0,
            ttl: 60,
          });
        } else {
          ch.pickups.push({
            id: this.nextEntityId++,
            kind: 'nutrient',
            x: en.x,
            y: en.y,
            radius: 13,
            hungerRestore: en.kind === 'brute' ? 32 : 20,
            hpRestore: en.kind === 'brute' ? 16 : 9,
            scoreValue: 25,
            biomassValue: en.kind === 'brute' || en.kind === 'hunter' ? 18 : 10,
            bobPhase: Math.random() * Math.PI * 2,
            ttl: 30,
          });
        }
      }
      this.emitHud();
    }
  }

  private tryUnlockBestiary(kind: Enemy['kind']): void {
    const res = recordFaunaEncounter(this.bestiary, kind, this.elapsedSec);
    if (res.newlyUnlocked) {
      this.bestiary = res.nextProgress;
      this.saveBestiary(this.bestiary);
      this.callbacks.onBestiaryChange?.(this.bestiary);
      this.callbacks.onBestiaryUnlock?.(getBestiaryEntry(kind));
      this.emitHud();
    }
  }

  private damagePlayer(
    amount: number,
    sourceName: string,
    knockAngle: number,
    knockForce: number,
    attacker?: Enemy
  ): void {
    const p = this.player;
    if (p.invulnTimer > 0 || this.phase !== 'playing') return;
    p.hp = clamp(p.hp - amount, 0, p.maxHp);
    p.invulnTimer = 0.45;
    p.hitFlash = 0.12;
    p.vx += Math.cos(knockAngle) * knockForce;
    p.vy += Math.sin(knockAngle) * knockForce;
    this.trauma = Math.min(1, this.trauma + 0.52);
    this.hitstopTimer = 0.045;
    this.lastDamageSource = sourceName;
    this.audio.playPlayerHurt();
    this.spawnFloatingText(p.x + Math.cos(p.angle) * 35, p.y + Math.sin(p.angle) * 35, `-${Math.round(amount)}`, '#f87171', 1.15);

    if (attacker && attacker.aiState !== 'ko') {
      const matStats = computeMatriarchStats(this.evolution, this.appearance);
      if (matStats.reflectRatio > 0) {
        const refl = Math.max(4, Math.round(amount * matStats.reflectRatio));
        this.audio.playReflect();
        this.damageEnemy(attacker, refl, knockAngle + Math.PI, 160, true, 'reflect');
      }
    }

    this.emitHud();
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const n = this.nest;
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    const inStealthNest = Boolean(n?.playerInside && n.suitability === 'stealth');
    const inDefenseNest = Boolean(n?.playerInside && n.suitability === 'defense');

    let activeAttackers = 0;
    for (const en of this.enemies) {
      if (en.hasToken && en.aiState !== 'ko') activeAttackers++;
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];

      if (en.aiState === 'ko') {
        en.koTimer -= dt;
        en.x += en.vx * dt;
        en.y += en.vy * dt;
        en.vx *= 0.88;
        en.vy *= 0.88;
        if (en.koTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      const distToPlayer = Math.hypot(p.x - en.x, p.y - en.y);
      if (en.kind !== 'boss' && distToPlayer > 1450) {
        this.enemies.splice(i, 1);
        continue;
      }

      if (distToPlayer <= 440 && !this.bestiary[en.kind].discovered) {
        this.tryUnlockBestiary(en.kind);
      }

      en.disengageCooldown = Math.max(0, en.disengageCooldown - dt);

      if (en.burnTimer > 0) {
        en.burnTimer -= dt;
        en.burnTickTimer -= dt;
        if (en.burnTickTimer <= 0) {
          en.burnTickTimer = 0.45;
          this.damageEnemy(en, 6, en.angle + Math.PI, 15, true, 'thermal');
          if (en.hp <= 0) continue;
        }
      }

      if ((en.acidTimer ?? 0) > 0) {
        en.acidTimer = Math.max(0, (en.acidTimer ?? 0) - dt);
        en.acidTickTimer = (en.acidTickTimer ?? 0.35) - dt;
        if (Math.random() < dt * 8) {
          this.spawnParticle({
            x: en.x + (Math.random() - 0.5) * en.radius,
            y: en.y + (Math.random() - 0.5) * en.radius,
            z: 14 + Math.random() * 16,
            vx: (Math.random() - 0.5) * 32,
            vy: (Math.random() - 0.5) * 32,
            vz: 38 + Math.random() * 35,
            size: 3.6 + Math.random() * 2.5,
            color: Math.random() < 0.5 ? '#a3e635' : '#65a30d',
            alpha: 0.9,
            maxLife: 0.38,
            gravity: -15,
            kind: 'circle',
          });
        }
        if ((en.acidTickTimer ?? 0) <= 0) {
          en.acidTickTimer = 0.35;
          en.armor = Math.max(0, en.armor - 0.08);
          this.damageEnemy(en, ACID_MELT_TICK_DAMAGE, en.angle + Math.PI, 18, true, 'acid');
          if (en.hp <= 0) continue;
        }
      }

      if (en.stunTimer > 0) {
        en.stunTimer -= dt;
        en.vx *= 0.84;
        en.vy *= 0.84;
        en.x += en.vx * dt;
        en.y += en.vy * dt;
        continue;
      }

      let onIce = false;
      let inAcid = false;
      for (const chunk of this.activeChunks) {
        for (const prop of chunk.props) {
          if (prop.kind === 'ice_patch' && Math.hypot(en.x - prop.x, en.y - prop.y) <= prop.radius) {
            onIce = true;
          } else if (prop.kind === 'acid_pool' && Math.hypot(en.x - prop.x, en.y - prop.y) <= prop.radius) {
            inAcid = true;
          }
        }
      }
      const speedMod = inAcid ? 0.55 : 1.0;

      if (en.aggroState === 'idle' || en.aggroState === 'patrol') {
        en.hasToken = false;
        en.stateTimer -= dt;

        if (en.kind === 'vine') {
          en.vx = 0;
          en.vy = 0;
        } else if (en.aggroState === 'idle') {
          en.vx *= 0.84;
          en.vy *= 0.84;
          if (en.kind === 'hunter') {
            en.spotlightAngle = en.angle + Math.sin(this.time * 1.4 + en.id) * 0.55;
          }
          if (en.stateTimer <= 0) {
            const pa = Math.random() * Math.PI * 2;
            const pd = 75 + Math.random() * 90;
            en.patrolTargetX = en.homeX + Math.cos(pa) * pd;
            en.patrolTargetY = en.homeY + Math.sin(pa) * pd;
            en.aggroState = 'patrol';
            en.stateTimer = 2.4 + Math.random() * 1.8;
          }
        } else {
          const pdx = en.patrolTargetX - en.x;
          const pdy = en.patrolTargetY - en.y;
          const pd = Math.hypot(pdx, pdy);
          if (pd < 22 || en.stateTimer <= 0) {
            en.aggroState = 'idle';
            en.stateTimer = 1.0 + Math.random() * 1.5;
          } else {
            const pa = Math.atan2(pdy, pdx);
            en.angle = lerpAngle(en.angle, pa, Math.min(1, dt * 5));
            en.vx = lerp(en.vx, Math.cos(pa) * en.speed * 0.48 * speedMod, Math.min(1, dt * 6));
            en.vy = lerp(en.vy, Math.sin(pa) * en.speed * 0.48 * speedMod, Math.min(1, dt * 6));
            if (en.kind === 'hunter') {
              en.spotlightAngle = lerpAngle(en.spotlightAngle ?? pa, pa + Math.sin(this.time * 1.8 + en.id) * 0.4, Math.min(1, dt * 5));
            }
          }
        }

        en.x += en.vx * dt;
        en.y += en.vy * dt;
        en.gaitPhase += (Math.hypot(en.vx, en.vy) * dt) / 12;
        this.pushEnemyOutOfObstacles(en);

        if (en.disengageCooldown <= 0) {
          let sightRadius = en.aggroSightRadius * (matStats.silentMovement ? 0.75 : 1.0);
          if (inStealthNest) sightRadius *= 0.32;
          if (inDefenseNest && (n?.scentAlertOutside ?? 0) <= 0) sightRadius *= 0.55;

          let spotted = distToPlayer <= sightRadius;
          if (!spotted && en.kind === 'hunter' && !inStealthNest) {
            spotted = isTargetInCone(en.x, en.y, en.spotlightAngle ?? en.angle, en.aggroSightRadius + 85, 0.42, p.x, p.y, p.radius);
          }
          if (!spotted && en.kind !== 'vine' && !inStealthNest) {
            for (const rp of this.acousticRipples) {
              if (rp.loudness >= 58 && Math.hypot(rp.x - en.x, rp.y - en.y) <= rp.maxRadius * 0.82) {
                spotted = true;
                break;
              }
            }
          }

          if (spotted) {
            en.aggroState = 'combat';
            en.leashTimer = 0;
            en.aiState = en.kind === 'spitter' || en.kind === 'hunter' ? 'kite' : en.kind === 'vine' ? 'patrol' : 'approach';
            en.stateTimer = 0.45;
          }
        }
        continue;
      }

      if (en.aggroState === 'returning') {
        en.hasToken = false;
        const hdx = en.homeX - en.x;
        const hdy = en.homeY - en.y;
        const hd = Math.hypot(hdx, hdy);
        if (hd <= 56) {
          en.aggroState = 'patrol';
          en.stateTimer = 1.4;
          en.patrolTargetX = en.homeX + (Math.random() - 0.5) * 140;
          en.patrolTargetY = en.homeY + (Math.random() - 0.5) * 140;
        } else {
          const ha = Math.atan2(hdy, hdx);
          en.angle = lerpAngle(en.angle, ha, Math.min(1, dt * 6));
          en.vx = lerp(en.vx, Math.cos(ha) * en.speed * 1.12 * speedMod, Math.min(1, dt * 7));
          en.vy = lerp(en.vy, Math.sin(ha) * en.speed * 1.12 * speedMod, Math.min(1, dt * 7));
          en.x += en.vx * dt;
          en.y += en.vy * dt;
          en.gaitPhase += (Math.hypot(en.vx, en.vy) * dt) / 12;
          this.pushEnemyOutOfObstacles(en);
        }
        continue;
      }

      const distPlayerFromCamp = Math.hypot(p.x - en.homeX, p.y - en.homeY);
      const hiddenInNest = (inStealthNest || inDefenseNest) && (n?.scentAlertOutside ?? 0) <= 0;
      if (distPlayerFromCamp > en.territoryRadius || hiddenInNest) {
        en.leashTimer += dt;
        if (en.leashTimer >= ENEMY_LEASH_SECONDS) {
          en.aggroState = 'returning';
          en.hasToken = false;
          en.leashTimer = 0;
          en.disengageCooldown = 1.5;
          en.aiState = en.kind === 'spitter' || en.kind === 'hunter' ? 'kite' : 'approach';
          this.spawnFloatingText(en.x, en.y, 'Disengaged', '#94a3b8', 0.85);
          continue;
        }
      } else {
        en.leashTimer = Math.max(0, en.leashTimer - dt * 1.5);
      }

      const angleToPlayer = Math.atan2(p.y - en.y, p.x - en.x);
      en.stateTimer -= dt;

      if (en.kind === 'vine') {
        if (en.aiState === 'patrol') {
          if (distToPlayer < 195 && en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
            en.aiState = 'windup';
            en.stateTimer = 0.55;
            en.hasToken = true;
            activeAttackers++;
            this.audio.playTelegraph();
          }
        } else if (en.aiState === 'windup') {
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 2.2;
            en.hasToken = false;
            this.emitAcousticRipple(en.x, en.y, 200, 52, '#f43f5e');
            for (let t = 0; t < 4; t++) {
              const a = angleToPlayer + (t - 1.5) * 0.42;
              this.projectiles.push({
                id: this.nextEntityId++,
                x: en.x,
                y: en.y,
                vx: Math.cos(a) * 260,
                vy: Math.sin(a) * 260,
                radius: 6,
                damage: 11,
                life: 1.6,
                maxLife: 1.6,
                kind: 'thorn',
                fromEnemy: true,
              });
            }
          }
        } else if (en.stateTimer <= 0) {
          en.aiState = 'patrol';
        }
        continue;
      }

      if (en.kind === 'stalker') {
        if (en.aiState === 'approach' || en.aiState === 'orbit') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 8));
          let desiredVx = 0;
          let desiredVy = 0;
          if (distToPlayer > 175) {
            desiredVx = Math.cos(angleToPlayer) * en.speed * speedMod;
            desiredVy = Math.sin(angleToPlayer) * en.speed * speedMod;
            en.aiState = 'approach';
          } else {
            en.aiState = 'orbit';
            const tang = angleToPlayer + (Math.PI * 0.48) * en.orbitDir;
            desiredVx = Math.cos(tang) * en.speed * 0.92 * speedMod;
            desiredVy = Math.sin(tang) * en.speed * 0.92 * speedMod;
            if (en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
              en.aiState = 'windup';
              en.stateTimer = 0.38;
              en.hasToken = true;
              activeAttackers++;
              en.telegraphX = en.x + Math.cos(angleToPlayer) * 195;
              en.telegraphY = en.y + Math.sin(angleToPlayer) * 195;
              this.audio.playTelegraph();
            }
          }
          const lerpAmt = onIce ? dt * 2.2 : dt * 8;
          en.vx = lerp(en.vx, desiredVx, Math.min(1, lerpAmt));
          en.vy = lerp(en.vy, desiredVy, Math.min(1, lerpAmt));
        } else if (en.aiState === 'windup') {
          en.vx *= 0.8;
          en.vy *= 0.8;
          if (en.stateTimer <= 0) {
            en.aiState = 'lunge';
            en.stateTimer = 0.28;
            const lungeA = Math.atan2(en.telegraphY - en.y, en.telegraphX - en.x);
            en.angle = lungeA;
            en.vx = Math.cos(lungeA) * 520;
            en.vy = Math.sin(lungeA) * 520;
            this.emitAcousticRipple(en.x, en.y, 190, 58, '#fbbf24');
          }
        } else if (en.aiState === 'lunge') {
          if (distToPlayer <= p.radius + en.radius + 6) {
            this.damagePlayer(en.damage, 'Jungle Stalker', en.angle, 220, en);
            en.aiState = 'recover';
            en.stateTimer = 0.9;
            en.hasToken = false;
          } else if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 0.8;
            en.hasToken = false;
          }
        } else if (en.aiState === 'recover') {
          en.vx *= 0.88;
          en.vy *= 0.88;
          if (en.stateTimer <= 0) {
            en.aiState = 'orbit';
            en.stateTimer = 1.1 + Math.random() * 0.9;
          }
        }
      } else if (en.kind === 'brute') {
        if (en.aiState === 'approach') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 4.5));
          const lerpAmt = onIce ? dt * 1.8 : dt * 5;
          en.vx = lerp(en.vx, Math.cos(angleToPlayer) * en.speed * speedMod, Math.min(1, lerpAmt));
          en.vy = lerp(en.vy, Math.sin(angleToPlayer) * en.speed * speedMod, Math.min(1, lerpAmt));
          if (distToPlayer < 88 && en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
            en.aiState = 'windup';
            en.stateTimer = 0.65;
            en.hasToken = true;
            activeAttackers++;
            en.telegraphX = p.x;
            en.telegraphY = p.y;
            this.audio.playTelegraph();
          }
        } else if (en.aiState === 'windup') {
          en.vx *= 0.82;
          en.vy *= 0.82;
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 1.3;
            en.hasToken = false;
            this.trauma = Math.min(1, this.trauma + 0.25);
            this.emitAcousticRipple(en.telegraphX, en.telegraphY, 320, 80, '#f87171');
            if (Math.hypot(p.x - en.telegraphX, p.y - en.telegraphY) <= 62 + p.radius) {
              this.damagePlayer(en.damage, 'Ironclad Brute', angleToPlayer, 360, en);
            }
          }
        } else if (en.aiState === 'recover') {
          en.vx *= 0.85;
          en.vy *= 0.85;
          if (en.stateTimer <= 0) {
            en.aiState = 'approach';
            en.stateTimer = 0.8;
          }
        }
      } else if (en.kind === 'spitter') {
        if (en.aiState === 'kite') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 7));
          let moveAngle = angleToPlayer;
          let moveMult = 0.4;
          if (distToPlayer < 190) {
            moveAngle = angleToPlayer + Math.PI;
            moveMult = 1.05;
          } else if (distToPlayer > 330) {
            moveAngle = angleToPlayer;
            moveMult = 0.9;
          } else {
            moveAngle = angleToPlayer + (Math.PI * 0.5) * en.orbitDir;
            moveMult = 0.7;
          }
          const lerpAmt = onIce ? dt * 2 : dt * 6;
          en.vx = lerp(en.vx, Math.cos(moveAngle) * en.speed * moveMult * speedMod, Math.min(1, lerpAmt));
          en.vy = lerp(en.vy, Math.sin(moveAngle) * en.speed * moveMult * speedMod, Math.min(1, lerpAmt));

          if (distToPlayer < 410 && en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
            en.aiState = 'windup';
            en.stateTimer = 0.55;
            en.hasToken = true;
            activeAttackers++;
            en.telegraphX = p.x;
            en.telegraphY = p.y;
            this.audio.playTelegraph();
          }
        } else if (en.aiState === 'windup') {
          en.vx *= 0.8;
          en.vy *= 0.8;
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 1.5;
            en.hasToken = false;
            const shotA = Math.atan2(en.telegraphY - en.y, en.telegraphX - en.x);
            this.projectiles.push({
              id: this.nextEntityId++,
              x: en.x + Math.cos(shotA) * 16,
              y: en.y + Math.sin(shotA) * 16,
              vx: Math.cos(shotA) * 320,
              vy: Math.sin(shotA) * 320,
              radius: 7,
              damage: en.damage,
              life: 1.5,
              maxLife: 1.5,
              kind: 'spore',
              fromEnemy: true,
            });
          }
        } else if (en.stateTimer <= 0) {
          en.aiState = 'kite';
          en.stateTimer = 1.2;
        }
      } else if (en.kind === 'hunter') {
        en.spotlightAngle = lerpAngle(en.spotlightAngle ?? en.angle, angleToPlayer + Math.sin(this.time * 2.1 + en.id) * 0.25, Math.min(1, dt * 6));
        if (en.aiState === 'kite' || en.aiState === 'approach') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 8));
          let moveAngle = angleToPlayer;
          let moveMult = 0.65;
          if (distToPlayer < 210) {
            moveAngle = angleToPlayer + Math.PI;
            moveMult = 0.95;
          } else if (distToPlayer > 360) {
            moveAngle = angleToPlayer;
            moveMult = 1.0;
          } else {
            moveAngle = angleToPlayer + (Math.PI * 0.5) * en.orbitDir;
          }
          en.vx = lerp(en.vx, Math.cos(moveAngle) * en.speed * moveMult * speedMod, Math.min(1, dt * 6));
          en.vy = lerp(en.vy, Math.sin(moveAngle) * en.speed * moveMult * speedMod, Math.min(1, dt * 6));
          if (distToPlayer < 450 && en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
            en.aiState = 'windup';
            en.stateTimer = 0.45;
            en.hasToken = true;
            activeAttackers++;
            en.telegraphX = p.x;
            en.telegraphY = p.y;
            this.audio.playTelegraph();
          }
        } else if (en.aiState === 'windup') {
          en.vx *= 0.82;
          en.vy *= 0.82;
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 1.6;
            en.hasToken = false;
            const shotA = Math.atan2(en.telegraphY - en.y, en.telegraphX - en.x);
            const useNet = Math.random() < 0.38;
            this.emitAcousticRipple(en.x, en.y, 260, 72, '#fbbf24');
            this.projectiles.push({
              id: this.nextEntityId++,
              x: en.x + Math.cos(shotA) * 18,
              y: en.y + Math.sin(shotA) * 18,
              vx: Math.cos(shotA) * (useNet ? 290 : 390),
              vy: Math.sin(shotA) * (useNet ? 290 : 390),
              radius: useNet ? 11 : 5,
              damage: useNet ? 8 : en.damage,
              life: 1.5,
              maxLife: 1.5,
              kind: useNet ? 'net' : 'dart',
              fromEnemy: true,
            });
          }
        } else if (en.stateTimer <= 0) {
          en.aiState = 'kite';
          en.stateTimer = 1.1;
        }
      } else if (en.kind === 'boss') {
        if (en.aiState === 'approach') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 4));
          en.vx = lerp(en.vx, Math.cos(angleToPlayer) * en.speed * speedMod, Math.min(1, dt * 4.5));
          en.vy = lerp(en.vy, Math.sin(angleToPlayer) * en.speed * speedMod, Math.min(1, dt * 4.5));
          if (distToPlayer < 120 && en.stateTimer <= 0) {
            en.aiState = 'windup';
            en.stateTimer = 0.72;
            en.telegraphX = p.x;
            en.telegraphY = p.y;
            this.audio.playTelegraph();
          } else if (distToPlayer >= 120 && distToPlayer < 460 && en.stateTimer <= 0) {
            en.aiState = 'barrage';
            en.stateTimer = 0.65;
            en.telegraphX = en.x;
            en.telegraphY = en.y;
            this.audio.playTelegraph();
          }
        } else if (en.aiState === 'windup') {
          en.vx *= 0.8;
          en.vy *= 0.8;
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 1.2;
            this.trauma = Math.min(1, this.trauma + 0.45);
            this.emitAcousticRipple(en.telegraphX, en.telegraphY, 420, 92, '#f97316');
            if (Math.hypot(p.x - en.telegraphX, p.y - en.telegraphY) <= 88 + p.radius) {
              this.damagePlayer(en.damage, 'Apex Dreadgorgon', angleToPlayer, 420, en);
            }
          }
        } else if (en.aiState === 'barrage') {
          en.vx *= 0.8;
          en.vy *= 0.8;
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 1.6;
            this.emitAcousticRipple(en.x, en.y, 400, 90, '#f97316');
            for (let m = 0; m < 8; m++) {
              const a = (m / 8) * Math.PI * 2 + angleToPlayer;
              this.projectiles.push({
                id: this.nextEntityId++,
                x: en.x + Math.cos(a) * 28,
                y: en.y + Math.sin(a) * 28,
                vx: Math.cos(a) * 260,
                vy: Math.sin(a) * 260,
                radius: 9,
                damage: 18,
                life: 1.7,
                maxLife: 1.7,
                kind: 'mortar',
                fromEnemy: true,
              });
            }
          }
        } else if (en.stateTimer <= 0) {
          en.aiState = 'approach';
          en.stateTimer = 1.1;
        }
      }

      en.x += en.vx * dt;
      en.y += en.vy * dt;
      en.gaitPhase += (Math.hypot(en.vx, en.vy) * dt) / 12;
      this.pushEnemyOutOfObstacles(en);
    }
  }

  private pushEnemyOutOfObstacles(en: Enemy): void {
    for (const chunk of this.activeChunks) {
      for (const prop of chunk.props) {
        if (!prop.solid) continue;
        const res = resolveCircleObstaclePush(en.x, en.y, en.radius, prop.x, prop.y, prop.radius);
        if (res.collided) {
          en.x = res.x;
          en.y = res.y;
        }
      }
    }

    const n = this.nest;
    if (!n) return;
    for (const w of n.walls) {
      const res = resolveCircleObstaclePush(en.x, en.y, en.radius, w.x, w.y, w.radius);
      if (res.collided) {
        en.x = res.x;
        en.y = res.y;
      }
    }
    if (n.suitability === 'defense') {
      const gateX = n.x + Math.cos(n.entranceAngle) * (n.radius + 14);
      const gateY = n.y + Math.sin(n.entranceAngle) * (n.radius + 14);
      const gateRes = resolveCircleObstaclePush(en.x, en.y, en.radius, gateX, gateY, 42);
      if (gateRes.collided) {
        en.x = gateRes.x;
        en.y = gateRes.y;
      }
      const minDist = n.radius + en.radius + 4;
      const dx = en.x - n.x;
      const dy = en.y - n.y;
      const d = Math.hypot(dx, dy);
      if (d < minDist) {
        const nx = d > 0.001 ? dx / d : Math.cos(n.entranceAngle);
        const ny = d > 0.001 ? dy / d : Math.sin(n.entranceAngle);
        en.x = n.x + nx * minDist;
        en.y = n.y + ny * minDist;
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (pr.z !== undefined) {
        pr.vz = (pr.vz ?? 0) - (pr.gravity ?? 0) * dt;
        pr.z += pr.vz * dt;
        if (pr.kind === 'player_acid' && Math.random() < dt * 28) {
          this.spawnParticle({
            x: pr.x,
            y: pr.y,
            z: Math.max(2, pr.z - this.getGroundHeight2D(pr.x, pr.y)),
            vx: (Math.random() - 0.5) * 24,
            vy: (Math.random() - 0.5) * 24,
            vz: (Math.random() - 0.5) * 20,
            size: 3.5,
            color: '#a3e635',
            alpha: 0.85,
            maxLife: 0.22,
            gravity: 60,
            kind: 'circle',
          });
        }
      }

      if (pr.life <= 0) {
        if (pr.kind === 'player_acid') {
          this.detonateAcidSpit(pr.x, pr.y);
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      if (!pr.fromEnemy) {
        let hitEnemy: Enemy | undefined;
        for (const en of this.enemies) {
          if (en.aiState === 'ko') continue;
          if (Math.hypot(pr.x - en.x, pr.y - en.y) <= pr.radius + en.radius) {
            hitEnemy = en;
            break;
          }
        }
        if (hitEnemy) {
          if (pr.kind === 'player_acid') {
            this.detonateAcidSpit(pr.x, pr.y, hitEnemy);
          } else {
            this.damageEnemy(hitEnemy, pr.damage, Math.atan2(pr.vy, pr.vx), 60, true, 'brood');
          }
          this.projectiles.splice(i, 1);
          continue;
        }
      } else if (Math.hypot(pr.x - p.x, pr.y - p.y) <= pr.radius + p.radius && p.elev < 28) {
        const srcName =
          pr.kind === 'mortar'
            ? 'Apex Dreadgorgon'
            : pr.kind === 'dart' || pr.kind === 'net'
              ? 'Expedition Tracker'
              : pr.kind === 'spore'
                ? 'Spore Spitter'
                : 'Hazard Vine';
        this.damagePlayer(pr.damage, srcName, Math.atan2(pr.vy, pr.vx), 140);
        if (pr.kind === 'net') {
          p.netSlowTimer = 1.8;
          this.spawnFloatingText(p.x, p.y, 'Netted!', '#fbbf24', 1.0);
        }
        if (pr.kind === 'spore') {
          this.scorchDecals.push({
            id: this.nextEntityId++,
            x: pr.x,
            y: pr.y,
            radius: 26,
            life: 2.5,
            maxLife: 2.5,
            tickTimer: 0.25,
            kind: 'acid',
          });
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      // World prop impact check
      let hitProp = false;
      for (const chunk of this.activeChunks) {
        for (const prop of chunk.props) {
          const checkHit = pr.kind === 'player_acid' ? prop.kind !== 'acid_pool' : prop.solid;
          if (checkHit && Math.hypot(pr.x - prop.x, pr.y - prop.y) <= prop.radius + pr.radius) {
            hitProp = true;
            break;
          }
        }
        if (hitProp) break;
      }
      if (hitProp) {
        if (pr.kind === 'player_acid') {
          this.detonateAcidSpit(pr.x, pr.y);
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      // Ground terrain impact check for 3D arcing acid spit
      if (pr.kind === 'player_acid' && pr.z !== undefined) {
        const groundZ = 0; // pr.z is relative height above ground in 2D sim units
        if (pr.z <= groundZ) {
          this.detonateAcidSpit(pr.x, pr.y);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private updateScorchDecals(dt: number): void {
    for (let i = this.scorchDecals.length - 1; i >= 0; i--) {
      const d = this.scorchDecals[i];
      d.life -= dt;
      d.tickTimer -= dt;
      if (d.life <= 0) {
        this.scorchDecals.splice(i, 1);
        continue;
      }
      if (d.tickTimer <= 0) {
        d.tickTimer = 0.4;
        for (const en of this.enemies) {
          if (en.aiState === 'ko') continue;
          if (Math.hypot(en.x - d.x, en.y - d.y) <= d.radius + en.radius * 0.6) {
            if (d.kind === 'acid') {
              en.armor = Math.max(0, en.armor - 0.06);
              en.acidTimer = Math.max(en.acidTimer ?? 0, 1.6);
              this.damageEnemy(en, 8, en.angle + Math.PI, 12, true, 'acid');
            } else {
              this.damageEnemy(en, 4, en.angle + Math.PI, 10, true, 'thermal');
            }
          }
        }
      }
    }
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    for (const chunk of this.activeChunks) {
      for (let i = chunk.pickups.length - 1; i >= 0; i--) {
        const pk = chunk.pickups[i];
        if (pk.ttl > 0) {
          pk.ttl -= dt;
          if (pk.ttl <= 0) {
            chunk.pickups.splice(i, 1);
            continue;
          }
        }
        const d = Math.hypot(p.x - pk.x, p.y - pk.y);
        if (d < 72 && d > 1) {
          pk.x += ((p.x - pk.x) / d) * 155 * dt;
          pk.y += ((p.y - pk.y) / d) * 155 * dt;
        }
        if (d <= p.radius + pk.radius + 10) {
          if (pk.kind === 'wood') {
            const woodGain = pk.woodValue ?? 1;
            this.wood += woodGain;
            this.score += pk.scoreValue;
            if (this.score > this.bestScore) {
              this.bestScore = this.score;
              this.saveBestScore(this.bestScore);
            }
            this.audio.playEat();
            this.spawnFloatingText(pk.x, pk.y, `+${woodGain} Wood`, '#fde68a', 0.95);
          } else {
            const bioGain =
              pk.biomassValue ??
              (pk.kind === 'apex_core'
                ? 75
                : pk.kind === 'nutrient'
                  ? 10
                  : pk.kind === 'fruit'
                    ? 9
                    : pk.kind === 'grub'
                      ? 7
                      : pk.kind === 'tuber'
                        ? 6
                        : 4);
            p.hunger = clamp(p.hunger + pk.hungerRestore, 0, p.maxHunger);
            p.hp = clamp(p.hp + pk.hpRestore, 0, p.maxHp);
            this.score += pk.scoreValue;
            this.biomass += bioGain;
            this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
            if (this.score > this.bestScore) {
              this.bestScore = this.score;
              this.saveBestScore(this.bestScore);
            }
            this.audio.playEat();
            this.spawnFloatingText(
              pk.x,
              pk.y,
              pk.kind === 'apex_core' ? `APEX CORE +${bioGain} Bio!` : `+${pk.hungerRestore} Food · +${bioGain} Bio`,
              pk.kind === 'apex_core' ? '#fde047' : '#4ade80',
              pk.kind === 'apex_core' ? 1.25 : 0.95
            );
          }
          chunk.pickups.splice(i, 1);
          this.emitHud();
        }
      }
    }
  }

  private manageEnemySpawning(dt: number): void {
    this.hunterSquadCooldown = Math.max(0, this.hunterSquadCooldown - dt);
    this.bossSpawnTimer -= dt;

    const inNest = Boolean(this.nest?.playerInside);

    if (this.alertLevel >= 75 && this.hunterSquadCooldown <= 0 && !inNest) {
      this.alertLevel = 30;
      this.hunterSquadCooldown = 28;
      this.spawnEnemyAtRing(440, 'hunter');
      this.spawnEnemyAtRing(470, 'hunter');
      this.spawnEnemyAtRing(420, 'stalker');
      this.spawnFloatingText(this.player.x, this.player.y, 'Hunter Patrol Nearby!', '#fbbf24', 1.15, '🔦', 'alert');
    }

    const hasBoss = this.enemies.some((e) => e.kind === 'boss' && e.aiState !== 'ko');
    if (this.bossSpawnTimer <= 0 && !hasBoss && !inNest) {
      this.bossSpawnTimer = 115;
      this.audio.playBossAlert();
      this.spawnEnemyAtRing(480, 'boss');
      this.spawnFloatingText(this.player.x, this.player.y, 'APEX DREADGORGON NEARBY!', '#f97316', 1.3, '☠️', 'alert');
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    const dist = Math.hypot(this.player.x, this.player.y);
    const threat = calculateThreatLevel(this.elapsedSec, dist, this.kills);
    const maxEnemies = Math.min(18, 4 + threat * 2);
    this.spawnTimer = Math.max(1.4, 4.2 - threat * 0.25);

    if (this.enemies.length >= maxEnemies) return;

    const r = Math.random();
    let kind: EnemyKind = 'stalker';
    if (threat >= 3 && r > 0.72) kind = 'brute';
    else if (threat >= 2 && r > 0.45) kind = 'spitter';
    else if (threat >= 2 && r > 0.35) kind = 'vine';

    this.spawnEnemyAtRing(400 + Math.random() * 210, kind);
  }

  private spawnEnemyAtRing(ringRadius: number, kind: EnemyKind): void {
    const a = Math.random() * Math.PI * 2;
    let x = this.player.x + Math.cos(a) * ringRadius;
    let y = this.player.y + Math.sin(a) * ringRadius;
    if (this.nest) {
      const dN = Math.hypot(x - this.nest.x, y - this.nest.y);
      if (dN < this.nest.radius + 95) {
        x = this.nest.x + Math.cos(a) * (this.nest.radius + 125);
        y = this.nest.y + Math.sin(a) * (this.nest.radius + 125);
      }
    }

    const threat = calculateThreatLevel(this.elapsedSec, Math.hypot(this.player.x, this.player.y), this.kills);
    const scale = 1 + (threat - 1) * 0.08;

    let hp = 48 * scale;
    let speed = 195 + Math.min(55, threat * 5);
    let damage = 12;
    let radius = 16;
    let armor = 0;
    let aiState: Enemy['aiState'] = 'approach';

    if (kind === 'brute') {
      hp = 115 * scale;
      speed = 115 + Math.min(30, threat * 3);
      damage = 22;
      radius = 24;
      armor = 0.45;
    } else if (kind === 'spitter') {
      hp = 44 * scale;
      speed = 148;
      damage = 14;
      radius = 16;
      aiState = 'kite';
    } else if (kind === 'hunter') {
      hp = 68 * scale;
      speed = 175;
      damage = 15;
      radius = 17;
      armor = 0.15;
      aiState = 'kite';
    } else if (kind === 'boss') {
      hp = 440 + threat * 45;
      speed = 128;
      damage = 28;
      radius = 38;
      armor = 0.4;
      aiState = 'approach';
    } else if (kind === 'vine') {
      hp = 54 * scale;
      speed = 0;
      damage = 11;
      radius = 20;
      aiState = 'patrol';
    }

    const patrolA = Math.random() * Math.PI * 2;
    const patrolD = 75 + Math.random() * 85;
    const patrolAngle = Math.random() * Math.PI * 2;

    this.enemies.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: patrolAngle,
      radius,
      hp: Math.round(hp),
      maxHp: Math.round(hp),
      armor,
      speed,
      damage,
      aggroState: Math.random() < 0.35 ? 'idle' : 'patrol',
      homeX: x,
      homeY: y,
      patrolTargetX: x + Math.cos(patrolA) * patrolD,
      patrolTargetY: y + Math.sin(patrolA) * patrolD,
      territoryRadius: kind === 'boss' ? 580 : 450,
      aggroSightRadius: kind === 'boss' ? 320 : kind === 'hunter' ? 280 : kind === 'spitter' ? 255 : 220,
      leashTimer: 0,
      disengageCooldown: 0,
      aiState,
      stateTimer: 1.0 + Math.random() * 1.4,
      orbitDir: Math.random() < 0.5 ? 1 : -1,
      gaitPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      hasToken: false,
      koTimer: 0,
      koDuration: 0.36,
      telegraphX: x,
      telegraphY: y,
      stunTimer: 0,
      spotlightAngle: patrolAngle,
    });
  }

  private spawnAmbientLeaf(dt: number): void {
    this.ambientTimer -= dt;
    if (this.ambientTimer > 0) return;
    this.ambientTimer = 0.16;
    const x = this.player.x + (Math.random() - 0.5) * 620;
    const y = this.player.y + (Math.random() - 0.5) * 620;
    const isRain = this.activeWeatherVisual === 'acid_rain' && Math.random() < 0.7;
    this.spawnParticle({
      x,
      y,
      z: isRain ? 180 : 85,
      vx: isRain ? -40 : 18 + Math.random() * 20,
      vy: isRain ? 12 : 14 + Math.random() * 14,
      vz: isRain ? -320 : -14,
      size: isRain ? 2.5 : 3.5,
      color: isRain ? '#bef264' : Math.random() < 0.3 ? '#a7f3d0' : '#4ade80',
      alpha: 0.55,
      maxLife: isRain ? 0.6 : 2.6,
      gravity: 0,
      kind: 'leaf',
    });
  }

  private spawnParticle(opts: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    size: number;
    color: string;
    alpha: number;
    maxLife: number;
    gravity: number;
    kind: Particle['kind'];
  }): void {
    const pt = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    pt.active = true;
    pt.x = opts.x;
    pt.y = opts.y;
    pt.z = opts.z;
    pt.vx = opts.vx;
    pt.vy = opts.vy;
    pt.vz = opts.vz;
    pt.size = opts.size;
    pt.color = opts.color;
    pt.alpha = opts.alpha;
    pt.life = opts.maxLife;
    pt.maxLife = opts.maxLife;
    pt.gravity = opts.gravity;
    pt.kind = opts.kind;
    pt.rot = Math.random() * Math.PI * 2;
    pt.vrot = (Math.random() - 0.5) * 9;
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vz -= pt.gravity * dt;
      pt.z = Math.max(0, pt.z + pt.vz * dt);
      pt.rot += pt.vrot * dt;
    }
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1,
    icon?: string,
    source?: FloatingText['source'],
    elev = 36
  ): void {
    const ft = this.floatingTexts[this.floatTextCursor];
    this.floatTextCursor = (this.floatTextCursor + 1) % this.floatingTexts.length;
    ft.active = true;
    ft.x = x;
    ft.y = y;
    ft.vx = (Math.random() - 0.5) * 20;
    ft.vy = -26;
    ft.text = text;
    ft.color = color;
    ft.life = 0.88;
    ft.maxLife = 0.88;
    ft.scale = scale;
    ft.icon = icon;
    ft.source = source;
    ft.elev = elev;
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.elev = (ft.elev ?? 36) + 28 * dt;
      ft.x += ft.vx * dt;
      ft.vx *= 0.94;
    }
  }

  private updateWeather(dt: number): void {
    if (this.forcedWeather && this.forcedWeather !== 'clear') {
      this.weatherKind = this.forcedWeather;
      this.activeWeatherVisual = this.forcedWeather;
      this.weatherIntensity = Math.min(1, this.weatherIntensity + dt * 1.4);
    } else if (this.weatherKind === 'clear') {
      this.weatherIntensity = Math.max(0, this.weatherIntensity - dt * 0.45);
      if (this.weatherIntensity <= 0.01) {
        this.activeWeatherVisual = 'clear';
      }
      this.weatherCooldown -= dt;
      if (this.weatherCooldown <= 0) {
        const biome = getBiomeAt(this.player.x, this.player.y, this.seed);
        this.weatherKind = pickBiomeWeather(biome, Math.random());
        this.activeWeatherVisual = this.weatherKind;
        this.weatherTimer = 11 + Math.random() * 6;
        this.emitHud();
      }
    } else {
      this.weatherIntensity = Math.min(1, this.weatherIntensity + dt * 0.65);
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherKind = 'clear';
        this.weatherCooldown = 18 + Math.random() * 10;
        this.emitHud();
      }
    }
  }

  private triggerGameOver(): void {
    this.audio.playGameOver();
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.saveBestScore(this.bestScore);
    }
    const biomeId = getBiomeAt(this.player.x, this.player.y, this.seed);
    const summary: RunSummary = {
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      day: calculateDayNumber(this.elapsedSec),
      kills: this.kills,
      elapsedSec: Math.round(this.elapsedSec),
      biomeName: getBiomeDisplayName(biomeId),
      hatchlingsHatched: this.hatchlingsHatched,
      causeOfDeath: this.lastDamageSource,
    };
    this.setPhase('gameover', summary);
  }

  private emitOverlay(): void {
    if (!this.callbacks.onOverlayUpdate) return;
    const p = this.player;
    const projected: ProjectedFloatText[] = [];

    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      const gh = getTerrainHeight2D(ft.x, ft.y, this.seed);
      _vec3.set(ft.x * WORLD_SCALE, (gh + (ft.elev ?? 36)) * WORLD_SCALE, ft.y * WORLD_SCALE);
      _vec3.project(this.camera);
      if (_vec3.z > 1 || _vec3.z < -1) continue;
      const xPct = (_vec3.x * 0.5 + 0.5) * 100;
      const yPct = (-_vec3.y * 0.5 + 0.5) * 100;
      if (xPct < -5 || xPct > 105 || yPct < -5 || yPct > 105) continue;
      projected.push({
        id: i,
        xPct,
        yPct,
        text: ft.text,
        color: ft.color,
        alpha: clamp(ft.life / Math.max(0.01, ft.maxLife), 0, 1),
        scale: ft.scale,
        icon: ft.icon,
      });
    }

    const cues: AcousticCue[] = [];
    for (let i = 0; i < this.acousticRipples.length; i++) {
      const rp = this.acousticRipples[i];
      const d = Math.hypot(rp.x - p.x, rp.y - p.y);
      if (d > 720 || d < 24) continue;
      const angleToSound = Math.atan2(rp.y - p.y, rp.x - p.x);
      const offset = normalizeAngle(angleToSound - p.angle);
      const lifeRatio = clamp(rp.life / Math.max(0.01, rp.maxLife), 0, 1);
      const distRatio = 1 - clamp(d / 720, 0, 1);
      const intensity = clamp(lifeRatio * distRatio * (rp.loudness / 85), 0.15, 1);
      const kind: AcousticCue['kind'] = rp.isRoar
        ? 'roar'
        : rp.loudness >= 80
          ? 'tree'
          : rp.loudness >= 54
            ? 'combat'
            : 'step';
      cues.push({ id: rp.id, angleOffsetRad: offset, intensity, kind });
    }

    this.callbacks.onOverlayUpdate(projected, cues);
  }

  private emitHud(): void {
    const p = this.player;
    const dist = Math.hypot(p.x, p.y);
    const biomeId = getBiomeAt(p.x, p.y, this.seed);
    const weatherMods = getWeatherModifiers(this.activeWeatherVisual, this.weatherIntensity);
    const broodStats = computeBroodStats(this.evolution);
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    const bossEnemy = this.enemies.find((e) => e.kind === 'boss' && e.aiState !== 'ko');
    const droneCount = this.hatchlings.filter((h) => h.variant === 'drone').length;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      ghostHp: Math.round(p.ghostHp),
      hunger: Math.round(p.hunger),
      maxHunger: p.maxHunger,
      thermal: Math.round(p.thermal),
      maxThermal: p.maxThermal,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      day: calculateDayNumber(this.elapsedSec),
      biomeId,
      biomeName: getBiomeDisplayName(biomeId),
      weatherKind: this.weatherIntensity > 0.08 ? this.activeWeatherVisual : 'clear',
      weatherLabel: this.weatherIntensity > 0.08 ? weatherMods.label : 'Clear',
      threatLevel: calculateThreatLevel(this.elapsedSec, dist, this.kills),
      hatchlingCount: this.hatchlings.length,
      droneCount,
      eggCount: this.eggs.length,
      maxBrood: broodStats.maxBrood,
      unlimitedBrood: true,
      biomass: this.biomass,
      wood: this.wood,
      evolution: this.evolution,
      evolvedForm: matStats.evolvedForm,
      bestiaryCount: countDiscoveredFauna(this.bestiary),
      bestiaryTotal: BESTIARY_ENTRIES.length,
      kills: this.kills,
      elapsedSec: Math.round(this.elapsedSec),
      seed: this.seed,
      slashReadyRatio: 1 - clamp(p.slashCooldown / SLASH_COOLDOWN, 0, 1),
      acidSpitReady: p.acidSpitCooldown <= 0,
      acidSpitCooldownRatio: 1 - clamp(p.acidSpitCooldown / ACID_SPIT_COOLDOWN, 0, 1),
      eggReady: p.eggLayTimer <= 0 && canLayBroodEgg(p.hunger, this.eggs.length, this.hatchlings.length, p.eggCooldown, Infinity, EGG_HUNGER_COST),
      droneEggReady: p.eggLayTimer <= 0 && canLayBroodEgg(p.hunger, this.eggs.length, this.hatchlings.length, p.eggCooldown, Infinity, DRONE_EGG_HUNGER_COST),
      eggCooldownRatio: 1 - clamp(p.eggCooldown / (EGG_LAY_DURATION + 0.45), 0, 1),
      isLayingEgg: p.eggLayTimer > 0,
      leapReady: matStats.leapUnlocked && p.leapCooldown <= 0,
      leapCooldownRatio: matStats.leapUnlocked ? 1 - clamp(p.leapCooldown / LEAP_COOLDOWN, 0, 1) : 0,
      roarReady: p.roarCooldown <= 0,
      roarCooldownRatio: 1 - clamp(p.roarCooldown / ROAR_COOLDOWN, 0, 1),
      alertLevel: Math.round(this.alertLevel),
      inNest: Boolean(this.nest?.playerInside),
      nestBuilt: this.nest !== null,
      nestBuildMode: this.nestBuildMode,
      nestSuitability: this.nest ? this.nest.suitability : this.nestPreview ? this.nestPreview.suitability : null,
      nestReinforcement: this.nest ? this.nest.reinforcementLevel : 0,
      inAltar: p.inAltar,
      inAcid: p.inAcid,
      larderFood: this.nest ? Math.round(this.nest.larder.foodBank) : 0,
      larderMaxFood: this.nest ? this.nest.larder.maxFood : NEST_MAX_FOOD,
      nest: this.nest
        ? {
            x: this.nest.x,
            y: this.nest.y,
            active: this.nest.playerInside,
            suitability: this.nest.suitability,
            foodBank: Math.round(this.nest.larder.foodBank),
            maxFood: this.nest.larder.maxFood,
            radius: this.nest.radius,
            reinforcementLevel: this.nest.reinforcementLevel,
          }
        : null,
      boss: bossEnemy
        ? {
            name: 'Apex Dreadgorgon',
            hp: Math.max(0, Math.round(bossEnemy.hp)),
            maxHp: bossEnemy.maxHp,
          }
        : null,
      starving: p.hunger <= 0.1,
      muted: this.audio.isMuted(),
      viewMode: this.viewMode,
      pointerLocked: this.pointerLocked,
    });
  }

  private sync3DSceneEntities(): void {
    // 1. Props (Trees, Boulders, Crates, Altars, Outposts, Ice, Acid)
    const seenProps = new Set<number>();
    for (const chunk of this.activeChunks) {
      for (const prop of chunk.props) {
        seenProps.add(prop.id);
        let entry = this.propMeshes.get(prop.id);
        if (!entry) {
          const rM = prop.radius * WORLD_SCALE;
          const hM = prop.height * WORLD_SCALE;
          if (prop.kind === 'tree') {
            const treeHandle = buildTree3D(rM, hM, prop.variant, this.textures);
            entry = { kind: prop.kind, group: treeHandle.root, treeHandle };
          } else {
            const group = buildProp3D(prop.kind, rM, hM, prop.variant, this.textures);
            entry = { kind: prop.kind, group };
          }
          entry.group.position.set(
            prop.x * WORLD_SCALE,
            this.getGroundHeightMeters(prop.x, prop.y),
            prop.y * WORLD_SCALE
          );
          entry.group.rotation.y = prop.rotation;
          this.scene.add(entry.group);
          this.propMeshes.set(prop.id, entry);
        } else {
          entry.group.position.y = this.getGroundHeightMeters(prop.x, prop.y);
        }

        const melt = clamp(prop.acidMelt ?? 0, 0, 1);
        if (melt > 0) {
          entry.group.scale.set(1 + melt * 0.26, Math.max(0.18, 1 - melt * 0.8), 1 + melt * 0.26);
          if (!entry.treeHandle) {
            entry.group.traverse((child) => {
              const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
              if (mat && mat.emissive) {
                mat.emissive.set('#65a30d');
                mat.emissiveIntensity = 0.45 * melt;
              }
            });
          }
        }

        if (entry.treeHandle) {
          const th = entry.treeHandle;
          if (prop.isStump) {
            const fp = prop.fallProgress ?? 1;
            if (fp < 1) {
              th.trunkPivot.visible = true;
              th.trunkPivot.rotation.z = -fp * Math.PI * 0.48;
            } else {
              th.trunkPivot.visible = false;
            }
            if (prop.charred && !entry.charred) {
              entry.charred = true;
              th.trunkMat.color.set('#1f1d1b');
            }
          } else {
            const shake = prop.shakeTimer && prop.shakeTimer > 0 ? Math.sin(this.time * 48) * 0.12 : 0;
            th.trunkPivot.rotation.z = shake + Math.sin(this.time * 1.4 + prop.swayPhase) * 0.015;
            if (melt > 0) {
              th.trunkMat.emissive.set('#84cc16');
              th.trunkMat.emissiveIntensity = 0.55 * melt;
              th.canopyMat.color.set('#65a30d');
            } else if (prop.burningTimer && prop.burningTimer > 0) {
              th.trunkMat.emissive.set('#ea580c');
              th.trunkMat.emissiveIntensity = 0.7;
              th.canopyMat.color.set('#9a3412');
            } else if (prop.hitFlash > 0) {
              th.trunkMat.emissive.set('#ffffff');
              th.trunkMat.emissiveIntensity = 0.4;
            } else {
              th.trunkMat.emissive.set('#000000');
              th.trunkMat.emissiveIntensity = 0;
            }
          }
        }
      }
    }
    for (const [id, entry] of this.propMeshes.entries()) {
      if (!seenProps.has(id)) {
        this.scene.remove(entry.group);
        if (entry.treeHandle) entry.treeHandle.dispose();
        else disposeObject3D(entry.group);
        this.propMeshes.delete(id);
      }
    }

    // 2. Pickups
    const seenPickups = new Set<number>();
    for (const chunk of this.activeChunks) {
      for (const pk of chunk.pickups) {
        seenPickups.add(pk.id);
        let mesh = this.pickupMeshes.get(pk.id);
        if (!mesh) {
          mesh = buildPickup3D(pk.kind);
          this.scene.add(mesh);
          this.pickupMeshes.set(pk.id, mesh);
        }
        const bob = pk.kind === 'wood' ? 0 : Math.sin(this.time * 3 + pk.bobPhase) * 0.12;
        mesh.position.set(pk.x * WORLD_SCALE, getTerrainHeightMeters(pk.x, pk.y, this.seed) + bob, pk.y * WORLD_SCALE);
        if (pk.kind !== 'wood') mesh.rotation.y = this.time * 1.3 + pk.bobPhase;
      }
    }
    for (const [id, g] of this.pickupMeshes.entries()) {
      if (!seenPickups.has(id)) {
        this.scene.remove(g);
        disposeObject3D(g);
        this.pickupMeshes.delete(id);
      }
    }

    // 3. Burrow Nest & Preview Ring
    if (this.nest) {
      if (
        !this.nestVisual ||
        Math.abs(this.nestVisual.x - this.nest.x) > 1 ||
        Math.abs(this.nestVisual.y - this.nest.y) > 1 ||
        this.nestVisual.suitability !== this.nest.suitability ||
        this.nestVisual.reinforcement !== this.nest.reinforcementLevel
      ) {
        if (this.nestVisual) {
          this.scene.remove(this.nestVisual.handle.root);
          this.nestVisual.handle.dispose();
        }
        const handle = buildNest3D(
          this.nest.radius * WORLD_SCALE,
          this.nest.suitability,
          this.nest.reinforcementLevel,
          this.textures
        );
        handle.root.position.set(
          this.nest.x * WORLD_SCALE,
          getTerrainHeightMeters(this.nest.x, this.nest.y, this.seed),
          this.nest.y * WORLD_SCALE
        );
        this.scene.add(handle.root);
        this.nestVisual = {
          handle,
          x: this.nest.x,
          y: this.nest.y,
          suitability: this.nest.suitability,
          reinforcement: this.nest.reinforcementLevel,
        };
      }
      this.nestVisual.handle.canopyMat.opacity = this.nest.canopyAlpha;
    } else if (this.nestVisual) {
      this.scene.remove(this.nestVisual.handle.root);
      this.nestVisual.handle.dispose();
      this.nestVisual = null;
    }

    if (this.nestBuildMode && this.nestPreview) {
      if (!this.nestPreviewVisual) {
        this.nestPreviewVisual = buildNestPreview3D(this.nestPreview.radius * WORLD_SCALE);
        this.scene.add(this.nestPreviewVisual.root);
      }
      this.nestPreviewVisual.root.visible = true;
      this.nestPreviewVisual.root.position.set(
        this.nestPreview.x * WORLD_SCALE,
        getTerrainHeightMeters(this.nestPreview.x, this.nestPreview.y, this.seed),
        this.nestPreview.y * WORLD_SCALE
      );
      this.nestPreviewVisual.updateColor(this.nestPreview.suitability, this.nestPreview.valid, this.time);
    } else if (this.nestPreviewVisual) {
      this.nestPreviewVisual.root.visible = false;
    }

    // 4. Eggs & Allies (Hatchlings & Eyeless Drones)
    const seenEggs = new Set<number>();
    for (const egg of this.eggs) {
      seenEggs.add(egg.id);
      let g = this.eggMeshes.get(egg.id);
      if (!g) {
        g = buildEgg3D(egg.variant ?? 'skirmisher', this.textures);
        this.scene.add(g);
        this.eggMeshes.set(egg.id, g);
      }
      const pulse = 1 + Math.sin(this.time * 6 + egg.pulsePhase) * 0.08;
      g.scale.set(pulse, 2 - pulse, pulse);
      g.position.set(egg.x * WORLD_SCALE, this.raycastTerrainHeightMeters(egg.x * WORLD_SCALE, egg.y * WORLD_SCALE), egg.y * WORLD_SCALE);
    }
    for (const [id, g] of this.eggMeshes.entries()) {
      if (!seenEggs.has(id)) {
        this.scene.remove(g);
        disposeObject3D(g);
        this.eggMeshes.delete(id);
      }
    }

    const seenAllies = new Set<number>();
    for (const h of this.hatchlings) {
      seenAllies.add(h.id);
      let entry = this.allyMeshes.get(h.id);
      if (!entry || entry.matured !== h.matured || entry.variant !== h.variant) {
        if (entry) {
          this.scene.remove(entry.group);
          disposeObject3D(entry.group);
        }
        const group = buildAlly3D(h.variant, h.matured, this.textures);
        this.scene.add(group);
        entry = { group, matured: h.matured, variant: h.variant };
        this.allyMeshes.set(h.id, entry);
      }
      const groundH = this.getGroundHeightMeters(h.x, h.y);
      const elevOffset =
        h.variant === 'drone'
          ? (h.elev ?? 42) * WORLD_SCALE
          : Math.abs(Math.sin(h.gaitPhase)) * 0.08;
      entry.group.position.set(h.x * WORLD_SCALE, groundH + elevOffset, h.y * WORLD_SCALE);
      entry.group.rotation.y = -h.angle;
      if (h.variant === 'drone') {
        entry.group.rotation.x = h.flightRoll ?? 0;
        entry.group.rotation.z = -0.08;
        const flap = Math.sin(h.wingPhase ?? this.time * 18) * 0.72;
        const lw = entry.group.userData.leftWing as THREE.Object3D | undefined;
        const rw = entry.group.userData.rightWing as THREE.Object3D | undefined;
        if (lw) lw.rotation.x = -(0.18 + flap);
        if (rw) rw.rotation.x = 0.18 + flap;
      }
    }
    for (const [id, a] of this.allyMeshes.entries()) {
      if (!seenAllies.has(id)) {
        this.scene.remove(a.group);
        disposeObject3D(a.group);
        this.allyMeshes.delete(id);
      }
    }

    // 5. Enemies
    const seenEnemies = new Set<number>();
    for (const en of this.enemies) {
      seenEnemies.add(en.id);
      let rig = this.enemyMeshes.get(en.id);
      if (!rig) {
        rig = buildEnemy3D(en.kind, en.radius * WORLD_SCALE, this.textures);
        this.scene.add(rig.root);
        this.enemyMeshes.set(en.id, rig);
      }
      rig.root.position.set(en.x * WORLD_SCALE, this.getGroundHeightMeters(en.x, en.y), en.y * WORLD_SCALE);
      rig.root.rotation.y = -en.angle;
      if (en.aiState === 'ko') {
        const koRatio = clamp(en.koTimer / Math.max(0.01, en.koDuration), 0, 1);
        rig.root.scale.setScalar(koRatio);
      } else {
        rig.root.scale.setScalar(1);
      }
      if (rig.spotlight && en.spotlightAngle !== undefined) {
        rig.spotlight.rotation.y = -(en.spotlightAngle - en.angle);
      }
      rig.animate(this.time, en.gaitPhase, en.aiState, en.hitFlash, en.burnTimer, en.acidTimer ?? 0);
    }
    for (const [id, rig] of this.enemyMeshes.entries()) {
      if (!seenEnemies.has(id)) {
        this.scene.remove(rig.root);
        rig.dispose();
        this.enemyMeshes.delete(id);
      }
    }

    // 6. Projectiles
    const seenProj = new Set<number>();
    for (const pr of this.projectiles) {
      seenProj.add(pr.id);
      let m = this.projectileMeshes.get(pr.id);
      if (!m) {
        const col =
          pr.kind === 'player_acid'
            ? '#a3e635'
            : pr.kind === 'hatchling_acid'
              ? '#67e8f9'
              : pr.kind === 'mortar'
                ? '#f97316'
                : pr.kind === 'net'
                  ? '#fde68a'
                  : pr.kind === 'dart'
                    ? '#38bdf8'
                    : '#a3e635';
        const geo = new THREE.SphereGeometry(pr.radius * WORLD_SCALE, 8, 6);
        const mat = new THREE.MeshBasicMaterial({ color: col });
        m = new THREE.Mesh(geo, mat);
        this.scene.add(m);
        this.projectileMeshes.set(pr.id, m);
      }
      const pyM =
        pr.z !== undefined
          ? this.getGroundHeightMeters(pr.x, pr.y) + pr.z * WORLD_SCALE
          : this.getGroundHeightMeters(pr.x, pr.y) + 0.9;
      m.position.set(pr.x * WORLD_SCALE, pyM, pr.y * WORLD_SCALE);
    }
    for (const [id, m] of this.projectileMeshes.entries()) {
      if (!seenProj.has(id)) {
        this.scene.remove(m);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        this.projectileMeshes.delete(id);
      }
    }

    // 7. Scorch / Acid Decals
    const seenDecals = new Set<number>();
    for (const d of this.scorchDecals) {
      seenDecals.add(d.id);
      let m = this.decalMeshes.get(d.id);
      if (!m) {
        const geo = new THREE.CircleGeometry(d.radius * WORLD_SCALE, 16);
        geo.rotateX(-Math.PI * 0.5);
        const mat = new THREE.MeshBasicMaterial({
          color: d.kind === 'acid' ? '#84cc16' : '#f97316',
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
        });
        m = new THREE.Mesh(geo, mat);
        m.position.set(d.x * WORLD_SCALE, this.getGroundHeightMeters(d.x, d.y) + 0.08, d.y * WORLD_SCALE);
        this.scene.add(m);
        this.decalMeshes.set(d.id, m);
      }
      (m.material as THREE.MeshBasicMaterial).opacity = 0.52 * clamp(d.life / d.maxLife, 0, 1);
    }
    for (const [id, m] of this.decalMeshes.entries()) {
      if (!seenDecals.has(id)) {
        this.scene.remove(m);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        this.decalMeshes.delete(id);
      }
    }

    // 8. Expanding Ground 3D Acoustic Ripple Rings
    for (let i = 0; i < this.ripplePool.length; i++) {
      const slot = this.ripplePool[i];
      const rp = this.acousticRipples[i];
      if (!rp) {
        slot.mesh.visible = false;
        continue;
      }
      slot.mesh.visible = true;
      const rM = rp.radius * WORLD_SCALE;
      slot.mesh.scale.set(rM, 1, rM);
      slot.mesh.position.set(rp.x * WORLD_SCALE, getTerrainHeightMeters(rp.x, rp.y, this.seed) + 0.14, rp.y * WORLD_SCALE);
      slot.mat.color.set(rp.color);
      slot.mat.opacity = clamp((rp.life / Math.max(0.01, rp.maxLife)) * 0.72, 0, 0.78);
    }

    // 9. Instanced 3D Particles
    let activeCount = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      const gh = getTerrainHeightMeters(pt.x, pt.y, this.seed);
      const s = (pt.size * WORLD_SCALE) * clamp(pt.life / Math.max(0.01, pt.maxLife) + 0.25, 0.2, 1.2);
      _vec3.set(pt.x * WORLD_SCALE, gh + pt.z * WORLD_SCALE, pt.y * WORLD_SCALE);
      _quat.setFromAxisAngle(_upAxis, pt.rot);
      _scaleVec.set(s, s, s);
      _mat4.compose(_vec3, _quat, _scaleVec);
      this.particleInstanced.setMatrixAt(activeCount, _mat4);
      _tmpColor.set(pt.color);
      this.particleInstanced.setColorAt(activeCount, _tmpColor);
      activeCount++;
    }
    this.particleInstanced.count = activeCount;
    this.particleInstanced.instanceMatrix.needsUpdate = true;
    if (this.particleInstanced.instanceColor) {
      this.particleInstanced.instanceColor.needsUpdate = true;
    }

    // 10. 3D Claw Slash Arc
    if (this.slashAnimTimer > 0) {
      this.slashArcMesh.visible = true;
      const prog = 1 - this.slashAnimTimer / 0.18;
      this.slashArcMat.opacity = (1 - prog) * 0.75;
      const pGround = getTerrainHeightMeters(this.player.x, this.player.y, this.seed);
      this.slashArcMesh.position.set(
        this.player.x * WORLD_SCALE,
        pGround + this.player.elev * WORLD_SCALE + 1.05,
        this.player.y * WORLD_SCALE
      );
      this.slashArcMesh.rotation.y = -this.player.angle;
      const sScale = 1 + prog * 0.35;
      this.slashArcMesh.scale.set(sScale, 1, sScale * this.slashAnimDir);
    } else {
      this.slashArcMesh.visible = false;
    }
  }

  private updateCameraAndRigs(): void {
    const p = this.player;
    const pxM = p.x * WORLD_SCALE;
    const pzM = p.y * WORLD_SCALE;
    const pGroundM = this.raycastTerrainHeightMeters(pxM, pzM);
    const pElevM = p.elev * WORLD_SCALE;
    const speed = Math.hypot(p.vx, p.vy);
    const speedRatio = clamp(speed / 280, 0, 1.3);

    // Update sky/fog per biome + weather
    const biome: BiomeId = getBiomeAt(p.x, p.y, this.seed);
    const targetBg =
      biome === 'glacier'
        ? '#122936'
        : biome === 'caldera'
          ? '#241414'
          : biome === 'ruins'
            ? '#16241f'
            : '#0f231a';
    _bgColor.set(targetBg);
    (this.scene.background as THREE.Color).lerp(_bgColor, 0.05);
    this.fog.color.copy(this.scene.background as THREE.Color);
    const baseDensity = biome === 'glacier' ? 0.015 : 0.013;
    const weatherFogBoost =
      this.activeWeatherVisual === 'dense_fog'
        ? 0.022 * this.weatherIntensity
        : this.activeWeatherVisual === 'acid_rain'
          ? 0.008 * this.weatherIntensity
          : 0;
    this.fog.density = baseDensity + weatherFogBoost;

    // Update drifting atmospheric spores / embers around player
    const sporeTargetColor =
      biome === 'caldera'
        ? '#fb923c'
        : biome === 'glacier'
          ? '#bae6fd'
          : biome === 'ruins'
            ? '#6ee7b7'
            : '#d9f99d';
    _tmpColor.set(sporeTargetColor);
    this.sporeMat.color.lerp(_tmpColor, 0.04);
    const posAttr = this.sporePoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < SPORE_COUNT; i++) {
      const sx = this.sporeSeeds[i * 3];
      const sy = this.sporeSeeds[i * 3 + 1];
      const sz = this.sporeSeeds[i * 3 + 2];
      const driftX = pxM + sx + Math.sin(this.time * 0.45 + i * 0.7) * 1.6;
      const driftZ = pzM + sz + Math.cos(this.time * 0.38 + i * 1.1) * 1.6;
      const baseH = getTerrainHeightMeters(driftX / WORLD_SCALE, driftZ / WORLD_SCALE, this.seed);
      const driftY = baseH + ((sy + this.time * (biome === 'caldera' ? 0.75 : 0.22)) % 6.8);
      posAttr.setXYZ(i, driftX, driftY, driftZ);
    }
    posAttr.needsUpdate = true;

    // Move directional sun shadow frustum and rim light with player
    this.sunLight.position.set(pxM + 18, pGroundM + 32, pzM + 14);
    this.sunLight.target.position.set(pxM, pGroundM, pzM);
    this.rimLight.position.set(pxM - 16, pGroundM + 14, pzM - 14);
    this.rimLight.target.position.set(pxM, pGroundM, pzM);

    const eggLayProgress =
      p.eggLayTimer > 0 ? clamp(1 - p.eggLayTimer / Math.max(0.01, p.eggLayDuration), 0, 1) : 0;
    const activeHeading = this.phase === 'title' ? p.angle : p.bodyAngle;

    // Compute heat-source proximity (Nest Thermal Vent, burning trees, thermal scorch puddles, caldera warmth, active breath)
    let heatGlowFactor = biome === 'caldera' ? 0.45 : 0;
    if (p.isBreathing) {
      heatGlowFactor = Math.max(heatGlowFactor, 0.65);
    }
    if (this.nest) {
      const ventDist = Math.hypot(p.x - this.nest.vent.x, p.y - this.nest.vent.y);
      const ventMaxDist = this.nest.vent.radius + 145;
      if (ventDist < ventMaxDist) {
        heatGlowFactor = Math.max(heatGlowFactor, 1 - ventDist / ventMaxDist);
      }
    }
    for (let i = 0; i < this.scorchDecals.length; i++) {
      const d = this.scorchDecals[i];
      if (d.kind !== 'thermal') continue;
      const dist = Math.hypot(p.x - d.x, p.y - d.y);
      const maxD = d.radius + 115;
      if (dist < maxD) {
        heatGlowFactor = Math.max(heatGlowFactor, (1 - dist / maxD) * 0.9);
      }
    }
    for (let c = 0; c < this.activeChunks.length; c++) {
      const props = this.activeChunks[c].props;
      for (let i = 0; i < props.length; i++) {
        const prop = props[i];
        if (prop.kind !== 'tree' || (prop.burningTimer ?? 0) <= 0) continue;
        const dist = Math.hypot(p.x - prop.x, p.y - prop.y);
        const maxD = prop.radius + 130;
        if (dist < maxD) {
          heatGlowFactor = Math.max(heatGlowFactor, 1 - dist / maxD);
        }
      }
    }

    const recentEggBoost = Math.max(
      eggLayProgress > 0 ? Math.sin(eggLayProgress * Math.PI) * 0.9 : 0,
      clamp(this.recentEggLayTimer / 6.0, 0, 1)
    );
    const broodGlowBoost = clamp(Math.max(heatGlowFactor * 0.95, recentEggBoost), 0, 1.2);

    // Sync Third-Person Xenogorgon Rig with terrain-raycasted 2-bone IK & spring-damped secondary motion
    this.thirdPersonRig.root.position.set(pxM, pGroundM + pElevM, pzM);
    this.thirdPersonRig.root.rotation.y = -activeHeading;
    this.thirdPersonRig.animate({
      time: this.time,
      dt: this.lastRenderDt,
      gaitPhase: p.gaitPhase,
      tailPhase: p.tailPhase,
      speedRatio,
      slashTimer: this.slashAnimTimer,
      slashDir: this.slashAnimDir,
      isBreathing: p.isBreathing,
      isSpittingAcid: p.acidSpitTimer > 0,
      hitFlash: p.hitFlash,
      worldPos: { x: pxM, y: pGroundM + pElevM, z: pzM },
      headingAngle: activeHeading,
      groundHeightAt: this.raycastTerrainHeightMeters,
      eggLayProgress,
      broodGlowBoost,
      heatGlowFactor,
      treadmillMode: this.phase === 'title' || !p.onGround || p.isLeaping,
    });

    const shakeMag = this.trauma * this.trauma * 0.14;
    const sx = (Math.random() * 2 - 1) * shakeMag;
    const sy = (Math.random() * 2 - 1) * shakeMag;

    if (this.phase === 'title') {
      this.thirdPersonRig.root.visible = true;
      this.fpRig.root.visible = false;
      const orbitA = this.time * 0.28 + 0.55;
      this.camera.position.set(pxM + Math.cos(orbitA) * 5.6, pGroundM + 2.4, pzM + Math.sin(orbitA) * 5.6);
      this.camera.lookAt(pxM + 0.4, pGroundM + 1.0, pzM);
      return;
    }

    if (this.viewMode === 'first') {
      this.thirdPersonRig.root.visible = false;
      this.fpRig.root.visible = true;

      const crouchOffset = this.nest?.playerInside ? -0.35 : 0;
      const eggBraceDip = eggLayProgress > 0 ? -Math.sin(eggLayProgress * Math.PI) * 0.28 : 0;
      const headBob = Math.sin(p.gaitPhase * 2) * 0.06 * speedRatio;
      const eyeY = pGroundM + pElevM + 1.48 + crouchOffset + eggBraceDip + headBob + sy;

      this.camera.position.set(pxM + sx, eyeY, pzM + sx * 0.5);
      const lookX = pxM + Math.cos(p.pitch) * Math.cos(p.angle) * 8;
      const lookY = eyeY + Math.sin(p.pitch) * 8;
      const lookZ = pzM + Math.cos(p.pitch) * Math.sin(p.angle) * 8;
      this.camera.lookAt(lookX, lookY, lookZ);

      this.fpRig.animate({
        time: this.time,
        gaitPhase: p.gaitPhase,
        speedRatio,
        isSprinting: p.isSprinting,
        isClimbing: p.isClimbing,
        slashTimer: this.slashAnimTimer,
        slashDir: this.slashAnimDir,
        isBreathing: p.isBreathing,
        isSpittingAcid: p.acidSpitTimer > 0,
        eggLayProgress,
      });
    } else {
      // Third-Person Predator View (inspect Xenogorgon + Abdomen/Torso customizations & Evolution morphs!)
      this.thirdPersonRig.root.visible = true;
      this.fpRig.root.visible = false;

      const dist = this.nest?.playerInside ? 4.4 : 6.0;
      const camY = pGroundM + pElevM + 2.9 - Math.sin(p.pitch) * 2.4 + sy;
      const camX = pxM - Math.cos(p.angle) * dist + sx;
      const camZ = pzM - Math.sin(p.angle) * dist;
      const terrainUnderCam = getTerrainHeightMeters(camX / WORLD_SCALE, camZ / WORLD_SCALE, this.seed);
      this.camera.position.set(camX, Math.max(terrainUnderCam + 0.75, camY), camZ);
      this.camera.lookAt(pxM + Math.cos(p.angle) * 1.6, pGroundM + pElevM + 1.15, pzM + Math.sin(p.angle) * 1.6);
    }
  }

  private render(): void {
    if (this.contextLost) return;
    this.sync3DSceneEntities();
    this.updateCameraAndRigs();
    this.renderer.render(this.scene, this.camera);

    if (this.minimapCanvas && this.minimapCtx && this.phase === 'playing') {
      renderMinimap(
        this.minimapCtx,
        this.minimapCanvas.width,
        this.player,
        this.activeChunks,
        this.enemies,
        this.eggs,
        this.hatchlings,
        this.nest
      );
    }
  }
}
