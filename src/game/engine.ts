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
  AFFINITY_PATH_LABELS,
  AffinityPath,
  canActivateForm,
  CharacterAppearance,
  commitLineage,
  computeBroodStats,
  computeMatriarchStats,
  createDefaultAppearance,
  createInitialEvolutionState,
  EvolutionState,
  EvolutionUpgradeId,
  getEvolvedFormName,
  getUpgradeAffinityPath,
  getUpgradeBlockReason,
  grantAffinity,
  purchaseUpgrade,
  resolveEvolvedForm,
  sanitizeAppearance,
  UpgradeBlockReason,
} from './evolution';
import {
  advanceQuests,
  allQuestsComplete,
  chainQuests,
  createQuestLog,
  questChainViews,
  questCompletion,
  QUEST_CATEGORIES,
  QUEST_TOTAL,
  QuestLog,
  QuestMetric,
} from './quests';
import { ARCHIVE_ENTRIES, getArchiveEntry, readArchiveEntry } from './story';
import {
  LAB_VOICE_LINES,
  RESEARCHER_DEATH_LINES,
  RESEARCHER_PANIC_LINES,
  RESEARCHER_VOICES,
  allResearcherClipIds,
  labClip,
  panicClip,
  researcherDeathClip,
  researcherSlot,
  allHumanClipIds,
  humanClip,
  humanVoicePack,
  type HumanVoiceGroup,
} from './voiceLines';
import {
  COCOON_DAMAGE_REDUCTION,
  COCOON_SECONDS,
  EGG_HATCH_MIN_SECONDS,
  EGG_HATCH_PROMPT_SECONDS,
  EGG_HATCH_SECONDS,
  FACEHUGGER_CHOICE_BIOMASS,
  GESTATION_BONUS_BIOMASS,
  GESTATION_SECONDS,
  formsForStage,
  getLifeStageDef,
  isLaterStage,
  LifeStage,
  lineageFormFor,
  stageCanUse,
  stageChoosesOnEntry,
  stageForBiomass,
  stageProgress,
  STAGE_FORMS,
  StageFormId,
  StageFormDef,
  StageFormPassive,
} from './lifecycle';
import {
  buildAlly3D,
  buildCocoon3D,
  buildEgg3D,
  buildEnemy3D,
  buildFirstPersonRig,
  buildFacehugger3D,
  buildNest3D,
  buildNestPreview3D,
  buildNymph3D,
  buildPickup3D,
  buildProp3D,
  buildTree3D,
  buildXenogorgon3DMesh,
  createSharedTextures,
  detectSoftwareWebGL,
  disposeObject3D,
  Egg3DHandle,
  Enemy3DRig,
  FirstPersonRig,
  LifeFormRig,
  Nest3DHandle,
  SharedTextures,
  Tree3DHandle,
  XenogorgonRig,
} from './models3d';
import { renderMinimap } from './renderer';
import {
  CAVERN_FLOOR_BASE_Y,
  CavernShaderUniforms,
  SINKHOLE_TRIGGER_RADIUS,
  buildCavernChunkMeshes,
  buildCavernClutter3D,
  buildCavernExitRamp3D,
  buildSinkholeSurface3D,
  createCavernPBRMaterial,
  generateCavernChunk,
  getCavernBiomeAt,
  getCavernCeilingHeightMeters,
  getCavernFloorHeight2D,
  getCavernFloorHeightMeters,
  resolveCavernWallPush,
  sampleCavernField,
} from './cavern';
import {
  CloudBankController,
  SkyChunkData,
  buildCloudBankLayer3D,
  buildSkyChunkGroup3D,
  generateSkyChunk,
  getHighAltitudeZone,
  getSkyPlatformNestBounds,
  isUnderSkyOverhang,
  sampleSkySupportAt,
  sampleSkyUpdraftAt,
} from './sky';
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
  clampThirdPersonZoom,
  computeRearAbdomenEggPosition,
  computeThirdPersonCameraFrame,
  DRONE_EGG_HUNGER_COST,
  EGG_HUNGER_COST,
  EGG_LAY_DURATION,
  ENEMY_LEASH_SECONDS,
  evaluateNestSite,
  getBiomeDisplayName,
  getNestSuitabilityName,
  getSkyWeatherLabel,
  getSubterraneanWeatherLabel,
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
  SAC_BIRTH_DURATION,
  SLASH_ARC_RAD,
  SLASH_COOLDOWN,
  stepSurvivalResources,
  THERMAL_HALF_ANGLE,
  THIRD_PERSON_ZOOM_DEFAULT,
  WING_FLAP_COOLDOWN,
  WING_FLAP_IMPULSE,
  WING_GLIDE_FALL_ACCEL,
  WING_GLIDE_MAX_FALL_SPEED,
  WING_GLIDE_MIN_HEIGHT,
  WING_GLIDE_SPEED_MULT,
  WIND_DASH_DAMAGE_MULT,
  WIND_DASH_HIT_PADDING,
  WIND_DASH_KNOCKBACK,
  WIND_DASH_LUNGE_SECONDS,
  WIND_DASH_MAX_RANGE,
  WIND_DASH_MIN_RANGE,
  WIND_DASH_RECOVER_HIT_SECONDS,
  WIND_DASH_RECOVER_SECONDS,
  WIND_DASH_SPEED,
  WIND_DASH_WINDUP_SECONDS,
  LAB_VOICE_RADIUS,
  computeVoiceDistance,
  computeVoicePan,
  FOOD_HEAL_MULT,
  stepOutOfCombatRegen,
  ULTRA_HEALTH_MULT,
  ULTRA_SPAWN_AFTER_PRIME_SECONDS,
  ULTRA_SPAWN_LATE_SECONDS,
  ULTRA_SPAWN_RING,
  CAMP_SPAWN_RADIUS,
  CAMP_CHATTER_RADIUS,
  CAMP_SIGHT_RADIUS,
  CAMPER_PANIC_RADIUS,
  CAMPER_CORNER_RADIUS,
  VLOGGER_FILM_BACKOFF,
  VLOGGER_FILM_APPROACH,
  ADVENTURER_SIGHT_RADIUS,
  ADVENTURER_DISCOVER_DELAY,
  ADVENTURER_COMBAT_RANGE,
  ADVENTURER_KEEP_DISTANCE,
  ADVENTURER_SHOT_DAMAGE,
  ADVENTURER_SHOT_SPEED,
  ADVENTURER_SHOT_WINDUP,
  ADVENTURER_SHOT_COOLDOWN,
  ADVENTURER_SHOT_KNOCKBACK,
  ADVENTURER_DISCOVERY_ALERT,
  LIVESTREAM_ALERT_PER_CAMERA_SEC,
  LIVESTREAM_START_VIEWERS,
  LIVESTREAM_VIEWERS_PER_CAMERA,
  LIVESTREAM_VIEWER_GROWTH,
  LIVESTREAM_VIEWER_MILESTONES,
  LIVESTREAM_MILESTONE_ALERT,
  LIVESTREAM_CLIP_OUT_VIEWERS,
  LIVESTREAM_CLIP_OUT_ALERT,
  LIVESTREAM_LOST_GRACE,
  LIVESTREAM_ENDED_LINGER,
} from './rules';
import {
  AcidCrater,
  bakeTerrainThermalScorch,
  buildChunkClutter3D,
  buildTerrainChunkMesh,
  createGroundDetailTextures,
  createTerrainPBRMaterial,
  deformTerrainAcidCrater,
  getCraterOffset2D,
  getTerrainHeight2D,
  GroundDetailTextures,
  TERRAIN_HOTSPOT_COUNT,
  TerrainShaderUniforms,
  WORLD_SCALE,
} from './terrain3d';
import {
  AcousticCue,
  AcousticRipple,
  BiomeId,
  BroodEgg,
  CaveEntrance,
  Enemy,
  EnemyKind,
  EvolvedForm,
  FloatingText,
  GamePhase,
  Hatchling,
  HudSnapshot,
  LifeChoiceView,
  NestPreview,
  NestWall,
  Particle,
  PickupItem,
  PlayerNest,
  PlayerState,
  ProjectedFloatText,
  Projectile,
  RunSummary,
  ScorchDecal,
  ViewMode,
  WeatherKind,
  WorldChunk,
  WorldLayer,
  WorldProp,
} from './types';
import { generateChunk, getBiomeAt, getCampLocation, getCaveEntrances, getPerimeterLocation, getSiteLocation } from './worldGen';

const PARTICLE_POOL_SIZE = 240;
const FLOAT_TEXT_POOL_SIZE = 44;
const RIPPLE_POOL_SIZE = 20;
const BEST_SCORE_STORAGE_KEY = 'xenogorgon_best_score_v1';
const BESTIARY_STORAGE_KEY = 'xenogorgon_bestiary_v1';
const APPEARANCE_STORAGE_KEY = 'xenogorgon_appearance_v1';
const BIOMES_STORAGE_KEY = 'xenogorgon_biomes_v1';
const ASCENSION_STORAGE_KEY = 'xenogorgon_ascensions_v1';
const ARCHIVE_STORAGE_KEY = 'xenogorgon_archive_v1';

/** All nine biome ids, used for the discovery strip's total. */
const BIOME_TOTAL = 9;

/** What a panicking dodo says. The professors' spoken lines live in voiceLines.ts. */
const DODO_CHATTER = ['BAWK!', 'BAWK BAWK!', '…kweh.', 'BAWK?'];
/** Internal state of the campers' livestream (projected to the HUD's LiveStreamView). */
interface LiveStreamState {
  status: 'live' | 'lost' | 'ended';
  viewers: number;
  peak: number;
  title: string;
  chat: string[];
  /** Seconds until the next chat line / hype check. */
  chatTimer: number;
  /** Grace left while no camera has the matriarch in frame. */
  lostTimer: number;
  /** How long an ended stream lingers on the HUD before it disappears. */
  endedTimer: number;
  /** Index of the next viewer milestone not yet crossed. */
  milestone: number;
  cameras: number;
  clipOut: boolean;
  endedReason: 'eaten' | 'signal' | null;
}

/** Who stands where at the Jungle Campsite (offsets from getCampLocation). */
const CAMP_HUMAN_SPAWNS: Array<{ kind: EnemyKind; ox: number; oy: number }> = [
  { kind: 'camper', ox: -26, oy: 36 },
  { kind: 'camper', ox: 56, oy: 30 },
  { kind: 'vlogger', ox: 36, oy: 0 },
  { kind: 'vlogger', ox: -22, oy: -34 },
  { kind: 'adventurer', ox: -120, oy: 26 },
  { kind: 'adventurer', ox: 128, oy: -12 },
];

const LIVESTREAM_TITLES = [
  'SOMETHING WEIRD IN THE JUNGLE',
  'WE FOUND A CREATURE (NOT CLICKBAIT)',
  'LIVE: THE CANOPY HAS A NEW APEX',
];

const LIVESTREAM_CHAT = [
  'WTF IS THAT',
  'is that real??',
  'that is NOT a dodo',
  'CHAT IS THAT A DINOSAUR',
  'clip it clip it clip it',
  'RUN',
  'it has THREE tongues??',
  'no way that is real',
  'call the police',
  'I am never camping again',
  'the eyes!!',
  'this is the best stream ever',
  'SOMEONE CALL THE EXPEDITION',
  'LMAOOO',
  'it just looked at the camera',
  'why is it so BIG',
  'mods pin this',
  'this beats the bear stream',
];

const LIVESTREAM_CHAT_VIRAL = [
  'IT IS TRENDING',
  'the clip is everywhere omg',
  'the Expedition is in chat',
  'NEWS IS PICKING THIS UP',
  'WE ARE SO VIRAL',
  'they are coming for it',
  'best clip of the year',
];

const isCampHumanKind = (kind: EnemyKind): boolean =>
  kind === 'camper' || kind === 'vlogger' || kind === 'adventurer';

/** 1200 -> "1.2K", 15000 -> "15K". */
const formatViewerCount = (n: number): string =>
  n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '')}K` : `${Math.round(n)}`;

const BIOME_IDS: BiomeId[] = [
  'canopy',
  'fernglade',
  'ruins',
  'caldera',
  'glacier',
  'high_canopy',
  'sky_ledges',
  'cavern',
  'thermal_abyss',
];

/** Props a larva can cling to: solid, climbable cover. */
const LATCHABLE_PROP_KINDS: string[] = [
  'tree',
  'boulder',
  'barricade',
  'outpost',
  'altar',
  'stalagmite',
  'crystal_cluster',
  'cave_pillar',
  'wind_spire',
];

/** What the larval sticky under-setae are currently holding on to. */
type LatchTarget = { kind: 'enemy'; enemy: Enemy } | { kind: 'prop'; prop: WorldProp };

const SPORE_COUNT = 180;
const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _tmpColor = new THREE.Color();
const _bgColor = new THREE.Color();
const _surfHemiSky = new THREE.Color('#86efac');
const _skyHemiSky = new THREE.Color('#bae6fd');
const _cavernHemiSky = new THREE.Color('#224b5c');
const _surfHemiGround = new THREE.Color('#142018');
const _skyHemiGround = new THREE.Color('#284638');
const _cavernHemiGround = new THREE.Color('#090d14');
const _raycaster = new THREE.Raycaster();
const _rayOrigin = new THREE.Vector3();
const _rayDown = new THREE.Vector3(0, -1, 0);
const _eggSocketWorld = new THREE.Vector3();
const _decalNorm = new THREE.Vector3();

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onOverlayUpdate?: (texts: ProjectedFloatText[], cues: AcousticCue[]) => void;
  onPhaseChange: (phase: GamePhase, summary?: RunSummary) => void;
  onBestiaryChange?: (bestiary: BestiaryMap) => void;
  onBestiaryUnlock?: (entry: BestiaryEntry) => void;
  onEvolutionChange?: (evolution: EvolutionState, biomass: number) => void;
  onAppearanceChange?: (appearance: CharacterAppearance) => void;
  /** Fired when the player reads a lab terminal; the app opens the archive on that entry. */
  onArchiveLog?: (entryId: string) => void;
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
  private terrainUniforms: TerrainShaderUniforms;
  private cavernFloorMat: THREE.MeshStandardMaterial;
  private cavernCeilingMat: THREE.MeshStandardMaterial;
  private cavernFloorUniforms: CavernShaderUniforms;
  private cavernCeilingUniforms: CavernShaderUniforms;

  // Player 3D Rigs & Bioluminescent Cavern Light
  private thirdPersonRig!: XenogorgonRig;
  private fpRig!: FirstPersonRig;
  private fpHolder = new THREE.Group();
  private playerCavernLight: THREE.PointLight;
  private viewMode: ViewMode = 'first';
  private thirdPersonZoomTarget = THIRD_PERSON_ZOOM_DEFAULT;
  private thirdPersonZoomCurrent = THIRD_PERSON_ZOOM_DEFAULT;
  private pointerLocked = false;
  private contextLost = false;

  // Dynamic 3D Entity Meshes
  private terrainMeshes = new Map<string, THREE.Mesh>();
  private clutterGroups = new Map<string, THREE.Group>();
  private skyChunkGroups = new Map<string, THREE.Group>();
  private cloudBank!: CloudBankController;
  private cavernFloorMeshes = new Map<string, THREE.Mesh>();
  private cavernCeilingMeshes = new Map<string, THREE.Mesh>();
  private cavernClutterGroups = new Map<string, THREE.Group>();
  private sinkholeMeshes: THREE.Group[] = [];
  private cavernExitMeshes: THREE.Group[] = [];
  private propMeshes = new Map<number, PropVisualEntry>();
  private pickupMeshes = new Map<number, THREE.Group>();
  private echoBeacons = new Map<number, THREE.Mesh>();
  private echoBeaconGeo: THREE.RingGeometry;
  private enemyMeshes = new Map<number, Enemy3DRig>();
  private eggMeshes = new Map<number, Egg3DHandle>();
  private hatchedEggBursts: Array<{
    id: number;
    x: number;
    y: number;
    altZ2D?: number;
    layer: WorldLayer;
    pulsePhase: number;
    timer: number;
    maxTimer: number;
    handle: Egg3DHandle;
  }> = [];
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
  /** Game time of the last hit taken; drives out-of-combat regeneration. */
  private lastHurtAt = -999;
  private regenerating = false;
  private regenPerSec = 0;

  private hitstopTimer = 0;
  private trauma = 0;
  private spawnTimer = 2.5;
  private skyEnemySpawnTimer = 5.5;
  private ambientTimer = 0.25;
  private hudSyncTimer = 0;
  private overlaySyncTimer = 0;
  private stepRippleTimer = 0;
  private alertLevel = 0;
  private hunterSquadCooldown = 18;
  private bossSpawnTimer = 85;
  /** The Gigantic Ultra wakes at most once per run. */
  private ultraSpawned = false;
  private primeKilledAt: number | null = null;

  // Jungle Campsite humans + the livestream they run when they spot the matriarch.
  private campSpawned = false;
  private campDiscovery = false;
  private campHumanVoiceCooldown = 0;
  private campStreamsRun = 0;
  private campRecTimer = 0;
  private liveStreamState: LiveStreamState | null = null;
  private acidHealTick = 0;
  private ventHealTick = 0;
  private recentEggLayTimer = 0;
  private sacBirthFlashTimer = 0;
  private sacBirthFlashMode: 'standard' | 'drone' | null = null;

  // Connected Surface <-> Subterranean Cavern & Sky Layer State
  private currentLayer: WorldLayer = 'surface';
  private caveBlend = 0;
  private skyBlend = 0;
  private windGustTimer = 0;
  private windGustCooldown = 12;
  private windGustActive = false;
  private windGustDirX = 1;
  private windGustDirY = 0;
  private caveEntrances: CaveEntrance[] = [];
  private tunnelTransition: { entrance: CaveEntrance; toLayer: WorldLayer; progress: number } | null = null;
  private portalCooldown = 0;
  private echoPulseTimer = 0;
  private echoOriginMeters = new THREE.Vector3();

  private chunks = new Map<string, WorldChunk>();
  private activeChunks: WorldChunk[] = [];
  private skyChunks = new Map<string, SkyChunkData>();
  private activeSkyChunks: SkyChunkData[] = [];
  private cavernChunks = new Map<string, { props: WorldProp[]; pickups: PickupItem[] }>();
  private activeCavernChunks: Array<{ props: WorldProp[]; pickups: PickupItem[] }> = [];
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
  private cavernAcidCraters: AcidCrater[] = [];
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

  // Run goals, the goals' pay-out banner, and the biome collection that outlives a run.
  private questLog: QuestLog = createQuestLog();
  private questBanner: { seq: number; title: string; rewardBiomass: number } | null = null;
  private questBannerSeq = 0;
  private questBannerTimer = 0;
  private biomesDiscovered: BiomeId[] = [];
  private runBiomesDiscovered = new Set<BiomeId>();
  private upgradesPurchased = 0;
  private mobilityDistanceAccum = 0;
  private biomeCheckTimer = 0;
  private ascensions = 0;
  private victoryTriggered = false;
  private lastPlayerX = 0;
  private lastPlayerY = 0;
  private thermalAffinityTicks = 0;
  // Wing Glide: cooldown between wing beats, and a short animation impulse for the rig.
  private wingFlapCooldown = 0;
  private wingFlapAnim = 0;

  // Site-501 archive: lab logs read from terminals (kept between runs).
  private archiveRead: string[] = [];
  private nearbyLogProp: WorldProp | null = null;

  // Living Site-501: dodos and surviving researchers spawned around the ruins / perimeter post.
  private siteResidentsSpawned = false;
  private residentChatCooldown = 0;

  // The Prime's three tongues: alternates between the brood barrage and the wind dash.
  private bossAttackCycle = 0;

  // Voices of the surviving professors carrying through the ruins near Site-501.
  private labVoiceTimer = 1.2;
  private labVoiceClipsPreloaded = false;

  // Lifecycle: a run starts as an egg and grows through the stages in lifecycle.ts.
  private lifeStage: LifeStage = 'egg';
  private biomassEarned = 0;
  private eggHatchTimer = EGG_HATCH_SECONDS;
  private eggAge = 0;
  private eggMesh: Egg3DHandle | null = null;
  private cocoonTimer = 0;
  private larvalRig: LifeFormRig | null = null;

  // Selection-based evolution: the form picked for the current stage, the choice the
  // run is waiting on, and the forms taken so far (for the run summary).
  private lifeForm: StageFormId | null = null;
  private pendingChoice: { stage: LifeStage; options: StageFormId[] } | null = null;
  private formChain: StageFormId[] = [];

  // Larval clinging: a facehugger can hold cover, or clamp onto a host's face and pupate inside it.
  private latchTarget: LatchTarget | null = null;
  private latchDrainTimer = 0;
  private latchPromptKind: 'enemy' | 'prop' | null = null;
  private gestationTimer = 0;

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
    this.biomesDiscovered = this.loadBiomesDiscovered();
    this.ascensions = this.loadAscensions();
    this.archiveRead = this.loadArchiveRead();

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

    this.camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.12, 220);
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
    const terrainPbr = createTerrainPBRMaterial(this.groundTextures);
    this.groundMat = terrainPbr.material;
    this.terrainUniforms = terrainPbr.uniforms;

    const cavFloorPbr = createCavernPBRMaterial(this.groundTextures, 'floor');
    this.cavernFloorMat = cavFloorPbr.material;
    this.cavernFloorUniforms = cavFloorPbr.uniforms;
    const cavCeilPbr = createCavernPBRMaterial(this.groundTextures, 'ceiling');
    this.cavernCeilingMat = cavCeilPbr.material;
    this.cavernCeilingUniforms = cavCeilPbr.uniforms;

    this.playerCavernLight = new THREE.PointLight('#22d3ee', 0, 26, 1.45);
    this.scene.add(this.playerCavernLight);

    this.echoBeaconGeo = new THREE.RingGeometry(0.45, 0.72, 18);
    this.echoBeaconGeo.rotateX(-Math.PI * 0.5);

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

    this.cloudBank = buildCloudBankLayer3D();
    this.scene.add(this.cloudBank.group);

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

    // Larval bodies (grub, cocoon, nymph) are their own models; the adult rig stays hidden behind them.
    if (this.larvalRig) {
      this.scene.remove(this.larvalRig.root);
      this.larvalRig.dispose();
      this.larvalRig = null;
    }
    const stageForm = this.currentForm();
    const body = stageForm?.body ?? getLifeStageDef(this.lifeStage).body;
    const isEgg = this.lifeStage === 'egg' && this.phase !== 'title';
    const isLarval = this.phase !== 'title' && (body === 'facehugger' || body === 'cocoon' || body === 'nymph' || stageForm !== null);
    if (isLarval) {
      this.larvalRig =
        body === 'cocoon' || body === 'brood_sac' || body === 'iron_sac'
          ? buildCocoon3D(this.textures, body === 'brood_sac' || body === 'iron_sac' ? body : 'base')
          : body === 'nymph' ||
              body === 'pyre_nymph' ||
              body === 'stalker_nymph' ||
              body === 'brood_nymph'
            ? buildNymph3D(
                this.textures,
                body === 'pyre_nymph' || body === 'stalker_nymph' || body === 'brood_nymph' ? body : 'base'
              )
            : buildFacehugger3D(
                this.textures,
                body === 'clasper' || body === 'skitter' ? body : 'base'
              );
      this.scene.add(this.larvalRig.root);
    }

    const stageScale = this.displayStageScale();
    this.thirdPersonRig.root.scale.setScalar(stageScale);
    this.fpRig.root.scale.setScalar(stageScale);
    this.thirdPersonRig.root.visible = !isEgg && !isLarval;
    this.fpRig.root.visible = false;
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
    this.minimapCtx = canvas ? canvas.getContext('2d') : null;
  }

  public getViewMode(): ViewMode {
    return this.viewMode;
  }

  public toggleViewMode(): ViewMode {
    if (!stageCanUse(this.lifeStage, 'switchView')) return this.viewMode;
    this.viewMode = this.viewMode === 'first' ? 'third' : 'first';
    this.emitHud();
    return this.viewMode;
  }

  public getThirdPersonZoom(): number {
    return this.thirdPersonZoomTarget;
  }

  public setThirdPersonZoom(zoom: number): number {
    this.thirdPersonZoomTarget = clampThirdPersonZoom(zoom);
    this.emitHud();
    return this.thirdPersonZoomTarget;
  }

  public adjustThirdPersonZoom(delta: number): number {
    return this.setThirdPersonZoom(this.thirdPersonZoomTarget + delta);
  }

  public resetThirdPersonZoom(): number {
    return this.setThirdPersonZoom(THIRD_PERSON_ZOOM_DEFAULT);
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
    this.awardBiomass(amount);
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.emitHud();
  }

  /** Adds biomass and counts it as earned — earned biomass is what grows the lifecycle. */
  private awardBiomass(amount: number): void {
    const value = Math.floor(amount);
    if (!Number.isFinite(value) || value <= 0) return;
    this.biomass += value;
    this.biomassEarned += value;
    this.checkLifecycleGrowth();
  }

  private checkLifecycleGrowth(): void {
    if (this.lifeStage === 'egg' || this.lifeStage === 'cocoon') return;
    if (this.pendingChoice) return;
    const apexReached = this.evolution.activeForm !== 'base';
    // The facehugger first specialises (after a little hunting), then spins in.
    if (this.lifeStage === 'facehugger') {
      if (!this.lifeForm && this.biomassEarned >= FACEHUGGER_CHOICE_BIOMASS) {
        this.openLifeChoice('facehugger');
        return;
      }
      if (this.biomassEarned >= 20) this.enterLifeStage('cocoon');
      return;
    }
    const target = stageForBiomass(this.biomassEarned, apexReached);
    if (isLaterStage(target, this.lifeStage)) this.enterLifeStage(target);
  }

  /** Body size used for rendering; the title screen always shows the adult matriarch. */
  private displayStageScale(): number {
    if (this.phase === 'title') return 1;
    return getLifeStageDef(this.lifeStage).radiusScale;
  }

  /** Health, body size and reach for the current stage, on top of the evolution bonuses. */
  private applyStageStats(healToFull: boolean): void {
    const p = this.player;
    if (!p) return;
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    const def = getLifeStageDef(this.lifeStage);
    const formHp = this.formStats().hp;
    const prevMax = Math.max(1, p.maxHp);
    const nextMax = Math.max(1, Math.round((def.hpBase + matStats.maxHpBonus) * formHp));
    p.maxHp = nextMax;
    p.radius = 21 * matStats.radiusMultiplier * def.radiusScale;
    if (healToFull) {
      p.hp = nextMax;
      p.ghostHp = nextMax;
    } else {
      const ratio = nextMax / prevMax;
      p.hp = clamp(p.hp * ratio, 1, nextMax);
      p.ghostHp = clamp(Math.max(p.ghostHp, p.hp), 0, nextMax);
    }
  }

  /** Growing into a new stage: a heal, a burst and a camera kick, like the apex payoff. */
  private enterLifeStage(next: LifeStage): void {
    if (next === this.lifeStage) return;
    this.lifeStage = next;
    // Forms belong to the stage that chose them; the accumulated passives live on in formChain.
    this.lifeForm = null;
    if (next !== 'egg') this.removeEggMesh();
    if (next === 'cocoon') this.cocoonTimer = COCOON_SECONDS;
    this.latchTarget = null;
    this.latchPromptKind = null;
    this.applyStageStats(true);
    this.rebuildPlayer3DRigs();

    const p = this.player;
    if (!p) return;
    p.invulnTimer = Math.max(p.invulnTimer, 1.4);
    this.trauma = Math.min(1, this.trauma + 0.6);
    this.audio.playHatch();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const spd = 70 + Math.random() * 150;
      this.spawnParticle({
        x: p.x,
        y: p.y,
        z: 16,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 60 + Math.random() * 120,
        size: 3 + Math.random() * 3,
        color: i % 2 === 0 ? '#67e8f9' : '#fde047',
        alpha: 1,
        maxLife: 0.85,
        gravity: 120,
        kind: 'spark',
      });
    }
    this.spawnFloatingText(p.x, p.y, `GREW · ${getLifeStageDef(next).name}`, '#67e8f9', 1.3, '🦴', 'alert');
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    // A stage that asks for a form pauses here until one is picked.
    if (stageChoosesOnEntry(next)) this.openLifeChoice(next);
    this.emitHud();
  }

  private ensureEggMesh(): void {
    if (this.eggMesh || this.lifeStage !== 'egg' || this.phase === 'title') return;
    const handle = buildEgg3D('skirmisher', this.textures);
    handle.root.scale.setScalar(2.2);
    this.scene.add(handle.root);
    this.eggMesh = handle;
  }

  private removeEggMesh(): void {
    if (!this.eggMesh) return;
    this.scene.remove(this.eggMesh.root);
    this.eggMesh.dispose();
    this.eggMesh = null;
  }

  /** The egg beat at the start of every run: hatch on its own, faster if the player helps. */
  private updateEggStage(dt: number): void {
    this.eggAge += dt;
    const prompted =
      this.justPressed.has('KeyE') || this.justPressed.has('Space') || this.mouseLeftBuffered > 0;
    this.eggHatchTimer -= dt + (prompted ? EGG_HATCH_PROMPT_SECONDS : 0);
    this.ensureEggMesh();
    if (this.eggHatchTimer <= 0 && this.eggAge >= EGG_HATCH_MIN_SECONDS) {
      this.hatchEgg();
    }
  }

  private hatchEgg(): void {
    this.eggHatchTimer = 0;
    this.removeEggMesh();
    this.audio.playRoar();
    this.enterLifeStage('facehugger');
    this.spawnFloatingText(this.player.x, this.player.y, 'HATCHED', '#fde047', 1.6, '🥚', 'alert');
    this.emitHud();
  }

  /** True when the current body actually has the monstrous wings (adult-stage body + wing forelimb). */
  private hasWingsActive(): boolean {
    return (
      computeMatriarchStats(this.evolution, this.appearance).hasMonstrousWings &&
      getLifeStageDef(this.lifeStage).body === 'matriarch'
    );
  }

  /** Test hook (URL parameter): switch the forelimbs to (or off) the monstrous wings. */
  public debugSetWings(on: boolean): void {
    this.setAppearance({
      ...this.appearance,
      limbs: {
        ...this.appearance.limbs,
        forelimbType: on ? 'monstrous_wings' : 'raptorial_2finger',
      },
    });
  }

  /** Test hook (URL parameter): spawn the Apex Dreadgorgon straight away. */
  public debugSpawnBoss(): void {
    this.bossSpawnTimer = 115;
    this.spawnEnemyAtRing(260, 'boss');
    this.audio.playBossAlert();
    this.spawnFloatingText(
      this.player.x,
      this.player.y,
      'APEX DREADGORGON NEARBY!',
      '#f97316',
      1.3,
      '☠️',
      'alert'
    );
  }

  /** Test hook (URL parameter): spawn the Gigantic Ultra straight away. */
  public debugSpawnUltra(): void {
    this.ultraSpawned = true;
    this.spawnEnemyAtRing(420, 'ultra');
    // Put her straight ahead of the matriarch (so the debug spawn is also a good look at her).
    const u = this.enemies.find((e) => e.kind === 'ultra');
    if (u) {
      u.x = this.player.x + Math.cos(this.player.angle) * 320;
      u.y = this.player.y + Math.sin(this.player.angle) * 320;
      u.homeX = u.x;
      u.homeY = u.y;
    }
    this.audio.playBossAlert();
    this.spawnFloatingText(this.player.x, this.player.y, 'GIGANTIC ULTRA APPROACHING!', '#f43f5e', 1.45, '💀', 'alert');
  }

  /** Test hook (URL parameter): hurt the player to a fraction of her health, to watch her regenerate. */
  public debugHurtPlayer(fraction = 0.45): void {
    const p = this.player;
    if (this.lifeStage === 'egg') return;
    p.hp = Math.max(1, Math.round(p.maxHp * fraction));
    p.ghostHp = Math.max(p.ghostHp, p.hp);
    this.lastHurtAt = this.elapsedSec;
    this.emitHud();
  }

  /** Test hook (URL parameter): put the player at Site-501 or the perimeter post. */
  public debugTeleportToSite(which: 'site' | 'perimeter'): void {
    const loc = which === 'site' ? getSiteLocation(this.seed) : getPerimeterLocation(this.seed);
    this.player.x = loc.x;
    this.player.y = loc.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.elev = 0;
    this.player.velZ = 0;
    this.player.onGround = true;
    this.player.altZ2D = this.getGroundHeight2D(loc.x, loc.y);
    this.lastPlayerX = loc.x;
    this.lastPlayerY = loc.y;
    this.ensureChunksAround(loc.x, loc.y);
    this.emitHud();
  }

  /** Test hook (URL parameter): put the player at the Jungle Campsite (humans wake on the next 0.4 s tick). */
  public debugTeleportToCamp(): void {
    const camp = getCampLocation(this.seed);
    // A short walk (≈21 m) west of the camp, facing it: the tents, fire and people are ahead.
    const x = camp.x - 520;
    const y = camp.y + 30;
    this.player.x = x;
    this.player.y = y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.elev = 0;
    this.player.velZ = 0;
    this.player.onGround = true;
    this.player.altZ2D = this.getGroundHeight2D(x, y);
    this.lastPlayerX = x;
    this.lastPlayerY = y;
    this.ensureChunksAround(x, y);
    this.emitHud();
  }

  /** Test hook, only reachable from URL parameters: jump straight to a life stage. */
  public debugSetStage(stage: LifeStage): void {
    if (stage === 'egg') return;
    const threshold =
      stage === 'facehugger' ? 0 : stage === 'nymph' ? 20 : stage === 'juvenile' ? 60 : 130;
    this.biomassEarned = Math.max(this.biomassEarned, threshold);
    this.removeEggMesh();
    this.enterLifeStage(stage);
    this.pendingChoice = null;
    if (stage === 'facehugger') this.lifeForm = null;
  }

  /** Test hook (URL parameter): pick a form without going through the choice screen. */
  public debugChooseForm(id: string): void {
    const form = STAGE_FORMS[id as StageFormId];
    if (!form) return;
    this.pendingChoice = { stage: form.stage, options: formsForStage(form.stage).map((f) => f.id) };
    this.chooseLifeForm(id);
  }

  /** Test hook (URL parameter): open the evolution choice for a stage straight away. */
  public debugOpenChoice(stage: string): void {
    if (stage === 'facehugger' || stage === 'cocoon' || stage === 'nymph') {
      this.openLifeChoice(stage as LifeStage);
    }
  }

  // ---- Selection-based evolution --------------------------------------------------------

  /** The form chosen for the current body, if any. */
  private currentForm(): StageFormDef | null {
    return this.lifeForm ? STAGE_FORMS[this.lifeForm] : null;
  }

  /** Stat multipliers accumulated from every form taken this run. */
  private formStats(): { hp: number; speed: number; slash: number; range: number } {
    let hp = 1;
    let speed = 1;
    let slash = 1;
    let range = 1;
    for (const id of this.formChain) {
      const mods = STAGE_FORMS[id].statMods;
      hp *= mods.hpScale ?? 1;
      speed *= mods.speedScale ?? 1;
      slash *= mods.slashScale ?? 1;
      range *= mods.rangeScale ?? 1;
    }
    return { hp, speed, slash, range };
  }

  /** Accumulated passive numbers across the forms taken this run. */
  private formPassive(key: keyof StageFormPassive, mode: 'mul' | 'max' | 'sum' = 'mul'): number {
    let acc = mode === 'mul' ? 1 : 0;
    for (const id of this.formChain) {
      const value = STAGE_FORMS[id].passive[key];
      if (typeof value !== 'number') continue;
      if (mode === 'mul') acc *= value;
      else if (mode === 'max') acc = Math.max(acc, value);
      else acc += value;
    }
    return acc;
  }

  private formPassiveFlag(key: keyof StageFormPassive): boolean {
    return this.formChain.some((id) => Boolean(STAGE_FORMS[id].passive[key]));
  }

  private gestationSeconds(): number {
    return GESTATION_SECONDS * this.formPassive('gestationScale', 'mul');
  }

  private latchReach(): number {
    return 78 * this.formPassive('latchRangeScale', 'mul');
  }

  private drainInterval(): number {
    return 0.5 * this.formPassive('drainIntervalScale', 'mul');
  }

  /** Opens the evolution choice for a stage; the run pauses until a form is picked. */
  private openLifeChoice(stage: LifeStage): void {
    if (this.pendingChoice) return;
    const options = formsForStage(stage).map((form) => form.id);
    if (options.length === 0) return;
    this.pendingChoice = { stage, options };
    this.clearInputState();
    this.exitPointerLock();
    this.audio.playHatch();
    this.emitHud();
  }

  /** Public entry point for the evolution choice screen. */
  public chooseLifeForm(id: string): boolean {
    const pending = this.pendingChoice;
    if (!pending) return false;
    const form = STAGE_FORMS[id as StageFormId];
    if (!form || form.stage !== pending.stage) return false;

    this.pendingChoice = null;
    this.lifeForm = form.id;
    this.formChain = [...this.formChain, form.id];
    if (form.lineage) {
      this.evolution = commitLineage(this.evolution, form.lineage);
      this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    }
    this.applyStageStats(true);
    this.rebuildPlayer3DRigs();
    if (pending.stage === 'cocoon') this.cocoonTimer = COCOON_SECONDS;
    this.audio.playHatch();
    this.audio.playRoar();
    this.trauma = Math.min(1, this.trauma + 0.5);
    this.spawnFloatingText(
      this.player.x,
      this.player.y,
      `EVOLVED · ${form.name}`,
      '#fde047',
      1.4,
      '⚡',
      'alert'
    );
    if (this.phase === 'playing') this.requestPointerLock();
    this.emitHud();
    return true;
  }

  /** Human-readable effect lines for a form card. */
  private formStatLines(form: StageFormDef): string[] {
    const lines: string[] = [];
    const pct = (value: number | undefined, label: string) => {
      if (typeof value !== 'number' || value === 1) return;
      const delta = Math.round((value - 1) * 100);
      lines.push(`${delta > 0 ? '+' : ''}${delta}% ${label}`);
    };
    pct(form.statMods.speedScale, 'speed');
    pct(form.statMods.hpScale, 'vitality');
    pct(form.statMods.slashScale, 'bite');
    pct(form.statMods.rangeScale, 'reach');
    const passive = form.passive;
    if (typeof passive.gestationScale === 'number' && passive.gestationScale < 1) {
      lines.push(`${Math.round((1 - passive.gestationScale) * 100)}% faster pupation`);
    }
    if (typeof passive.latchHoldScale === 'number' && passive.latchHoldScale > 1) {
      lines.push(`${Math.round((passive.latchHoldScale - 1) * 100)}% longer hold`);
    }
    if (typeof passive.latchRangeScale === 'number') pct(passive.latchRangeScale, 'latch reach');
    if (typeof passive.drainIntervalScale === 'number' && passive.drainIntervalScale < 1) {
      lines.push(`${Math.round((1 - passive.drainIntervalScale) * 100)}% faster drain`);
    }
    if (passive.stealthCling) lines.push('Cling unseen to cover');
    if (passive.broodCapBonus) lines.push(`+${passive.broodCapBonus} swarm cap`);
    if (passive.clutchEggs && passive.clutchEggs > 1) lines.push(`${passive.clutchEggs} eggs per clutch`);
    if (passive.cocoonDamageReduction) {
      lines.push(`${Math.round(passive.cocoonDamageReduction * 100)}% cocoon armour`);
    }
    if (passive.burstShockwave) lines.push(`Burst shockwave ${passive.burstShockwave} dmg`);
    if (typeof passive.acidCooldownScale === 'number' && passive.acidCooldownScale < 1) {
      lines.push(`${Math.round((1 - passive.acidCooldownScale) * 100)}% acid cooldown`);
    }
    if (typeof passive.acidDamageScale === 'number' && passive.acidDamageScale !== 1) {
      lines.push(`+${Math.round((passive.acidDamageScale - 1) * 100)}% acid damage`);
    }
    if (form.lineage) lines.push(`Commits the ${AFFINITY_PATH_LABELS[form.lineage]} lineage`);
    return lines.slice(0, 5);
  }

  private buildLifeChoiceView(): LifeChoiceView | null {
    const pending = this.pendingChoice;
    if (!pending) return null;
    const affinity = this.evolution.affinity;
    const paths: AffinityPath[] = ['thermal', 'mobility', 'brood'];
    const best = paths.reduce((a, b) => (affinity[b] > affinity[a] ? b : a), paths[0]);
    const options = pending.options.map((id) => {
      const form = STAGE_FORMS[id];
      return {
        id,
        name: form.name,
        blurb: form.blurb,
        stats: this.formStatLines(form),
        recommended: form.recommends === best,
      };
    });
    const title =
      pending.stage === 'facehugger'
        ? 'Hatch into what?'
        : pending.stage === 'cocoon'
          ? 'Pupate into what?'
          : 'Commit to a lineage';
    const subtitle =
      pending.stage === 'nymph'
        ? `Your play leans ${AFFINITY_PATH_LABELS[best]}. This locks the other two lineages for the rest of the run.`
        : pending.stage === 'facehugger'
          ? 'Your first hunt is behind you — the larva is ready to specialise.'
          : 'The shell is spinning. Choose what grows inside.';
    return { stage: pending.stage, title, subtitle, options };
  }

  // ---- Larval clinging (the sticky under-setae) -------------------------------------------

  /** Nearest thing the under-setae could grab: a living host first, then solid cover. */
  private findLatchTarget(): LatchTarget | null {
    if (!stageCanUse(this.lifeStage, 'latch')) return null;
    const p = this.player;
    let best: LatchTarget | null = null;
    let bestGap = this.latchReach();
    for (const en of this.enemies) {
      if (en.aiState === 'ko' || (en.layer ?? 'surface') !== this.currentLayer) continue;
      const gap = Math.hypot(en.x - p.x, en.y - p.y) - en.radius;
      if (gap < bestGap) {
        bestGap = gap;
        best = { kind: 'enemy', enemy: en };
      }
    }
    for (const chunk of this.getActiveLayerChunks()) {
      for (const prop of chunk.props) {
        if (!LATCHABLE_PROP_KINDS.includes(prop.kind)) continue;
        const gap = Math.hypot(prop.x - p.x, prop.y - p.y) - prop.radius;
        if (gap < bestGap) {
          bestGap = gap;
          best = { kind: 'prop', prop };
        }
      }
    }
    return best;
  }

  private isPropStillActive(prop: WorldProp): boolean {
    for (const chunk of this.getActiveLayerChunks()) {
      if (chunk.props.includes(prop)) return true;
    }
    return false;
  }

  private updateLatchPrompt(): void {
    const target = this.latchTarget ? null : this.findLatchTarget();
    const kind = target ? target.kind : null;
    if (kind !== this.latchPromptKind) {
      this.latchPromptKind = kind;
      this.emitHud();
    }
  }

  public toggleLatch(): void {
    if (!stageCanUse(this.lifeStage, 'latch')) return;
    if (this.latchTarget) {
      this.releaseLatch();
      return;
    }
    const target = this.findLatchTarget();
    const p = this.player;
    if (!target) {
      this.spawnFloatingText(p.x, p.y, 'Nothing to latch onto', '#a78bfa', 0.9);
      return;
    }
    this.latchTarget = target;
    this.latchDrainTimer = 0;
    this.gestationTimer = 0;
    this.audio.playNestClaim();
    this.spawnFloatingText(
      p.x,
      p.y,
      target.kind === 'enemy' ? 'FACE-HUGGED · pupating' : 'LATCHED · clinging',
      '#a3e635',
      1.05,
      '🪱'
    );
    this.emitHud();
  }

  private releaseLatch(): void {
    if (!this.latchTarget) return;
    this.latchTarget = null;
    this.latchDrainTimer = 0;
    this.gestationTimer = 0;
    this.audio.playSplinter();
    this.emitHud();
  }

  /** Returns true while the larva is holding on, so normal movement is skipped. */
  private updateLatch(dt: number): boolean {
    const target = this.latchTarget;
    if (!target) return false;
    const p = this.player;
    const moving =
      this.keysHeld.has('KeyW') ||
      this.keysHeld.has('KeyA') ||
      this.keysHeld.has('KeyS') ||
      this.keysHeld.has('KeyD') ||
      this.keysHeld.has('ArrowUp') ||
      this.keysHeld.has('ArrowDown') ||
      this.keysHeld.has('ArrowLeft') ||
      this.keysHeld.has('ArrowRight');
    if (moving) {
      this.releaseLatch();
      return false;
    }

    if (target.kind === 'enemy') {
      const en = target.enemy;
      if (!this.enemies.includes(en)) {
        this.releaseLatch();
        return false;
      }
      // A host that dies in the grip is still a host: pupate in the corpse.
      if (en.aiState === 'ko') {
        this.burstFromHost(en);
        return false;
      }

      // Ride the FACE: clamp to the front of the host's head, facing back into it.
      p.x = en.x + Math.cos(en.angle) * en.radius * 0.9;
      p.y = en.y + Math.sin(en.angle) * en.radius * 0.9;
      p.elev = 16; // lifted onto the head, not sitting at its feet
      p.velZ = 0;
      p.vx = 0;
      p.vy = 0;
      p.bodyAngle = en.angle + Math.PI;
      p.angle = p.bodyAngle;
      p.gaitPhase += dt * 6;

      // A hugged host is held: it cannot act while the facehugger is on it.
      en.stunTimer = Math.max(en.stunTimer, 0.4);
      en.hasToken = false;
      en.vx = 0;
      en.vy = 0;

      // Gestation: hold the host long enough and it pupates inside it.
      this.gestationTimer += dt;
      if (this.gestationTimer >= this.gestationSeconds()) {
        this.burstFromHost(en);
        return false;
      }

      this.latchDrainTimer -= dt;
      if (this.latchDrainTimer <= 0) {
        this.latchDrainTimer = this.drainInterval();
        this.damageEnemy(en, 4, p.bodyAngle, 0, true, 'latch');
        p.hunger = clamp(p.hunger + 2, 0, p.maxHunger);
        this.emitHud();
      }
      return true;
    }

    const prop = target.prop;
    if (!this.isPropStillActive(prop)) {
      this.releaseLatch();
      return false;
    }
    const a = Math.atan2(p.y - prop.y, p.x - prop.x);
    p.x = prop.x + Math.cos(a) * (prop.radius + 7);
    p.y = prop.y + Math.sin(a) * (prop.radius + 7);
    p.vx = 0;
    p.vy = 0;
    p.hunger = clamp(p.hunger + 6 * dt, 0, p.maxHunger);
    p.thermal = clamp(p.thermal + 9 * dt, 0, p.maxThermal);
    return true;
  }

  /** The host gives birth to the pupa: it dies, the run bursts out of it as a cocoon. */
  private burstFromHost(host: Enemy): void {
    const hx = host.x;
    const hy = host.y;
    this.releaseLatch();
    this.latchTarget = null;
    this.damageEnemy(host, Math.max(host.hp, 1) + 999, this.player.bodyAngle, 0, false, 'latch');
    this.awardBiomass(GESTATION_BONUS_BIOMASS);
    this.audio.playEggLay();
    this.trauma = Math.min(1, this.trauma + 0.7);
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      const spd = 90 + Math.random() * 190;
      this.spawnParticle({
        x: hx,
        y: hy,
        z: 18,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 50 + Math.random() * 140,
        size: 3 + Math.random() * 4,
        color: i % 3 === 0 ? '#f87171' : i % 3 === 1 ? '#fde047' : '#a3e635',
        alpha: 1,
        maxLife: 1.0,
        gravity: 130,
        kind: 'spark',
      });
    }
    this.spawnFloatingText(hx, hy, 'HOST BURST · PUPATING', '#f87171', 1.5, '🩸', 'alert');
    // An iron chrysalis bursts outward: anything close by takes the shockwave.
    const shock = this.formPassive('burstShockwave', 'max');
    if (shock > 0) {
      for (const en of this.enemies) {
        if (en.aiState === 'ko' || (en.layer ?? 'surface') !== this.currentLayer) continue;
        if (Math.hypot(en.x - hx, en.y - hy) <= 240 + en.radius) {
          this.damageEnemy(en, shock, Math.atan2(en.y - hy, en.x - hx), 240, false, 'claw');
        }
      }
    }
    this.enterLifeStage('cocoon');
    this.player.x = hx;
    this.player.y = hy;
    this.player.elev = 0;
    this.player.velZ = 0;
    this.player.altZ2D = this.getGroundHeight2D(hx, hy);
    this.emitHud();
  }

  /** The cocoon is a clutch: it can lay a brood egg on the spot before it bursts. */
  private layBroodFromCocoon(): void {
    const p = this.player;
    const cost = EGG_HUNGER_COST;
    if (p.hunger < cost + 4) {
      this.spawnFloatingText(p.x, p.y, 'Need Hunger', '#fbbf24', 0.9);
      return;
    }
    const broodStats = computeBroodStats(this.evolution);
    if (this.eggs.length + this.hatchlings.length >= this.broodCap()) {
      this.spawnFloatingText(p.x, p.y, 'Swarm at capacity', '#a78bfa', 0.9);
      return;
    }
    p.hunger = clamp(p.hunger - cost, 0, p.maxHunger);
    // A brood sac lays a double clutch.
    const clutch = Math.max(1, Math.round(this.formPassive('clutchEggs', 'max')));
    for (let e = 0; e < clutch; e++) {
      const a = Math.random() * Math.PI * 2;
      this.eggs.push({
        id: this.nextEntityId++,
        x: p.x + Math.cos(a) * 30,
        y: p.y + Math.sin(a) * 30,
        radius: 13,
        age: 0,
        hatchTime: broodStats.eggHatchTime,
        pulsePhase: Math.random() * Math.PI * 2,
        variant: this.evolution.broodVariant > 0 ? 'spitter' : 'skirmisher',
        layer: this.currentLayer,
        altZ2D: p.altZ2D,
        fromBirthingSac: false,
      });
    }
    this.audio.playEggLay();
    this.spawnFloatingText(
      p.x,
      p.y,
      clutch > 1 ? `CLUTCH LAID ×${clutch}` : 'CLUTCH LAID',
      '#a3e635',
      1.05,
      '🥚'
    );
    this.emitHud();
  }

  /** Real swarm ceiling — the Swarm Clutch upgrade, the brood branch and the forms raise it. */
  private broodCap(): number {
    return computeBroodStats(this.evolution).maxBrood + this.formPassive('broodCapBonus', 'sum');
  }

  private isEliteKind(kind: EnemyKind): boolean {
    return (
      kind === 'brute' ||
      kind === 'hunter' ||
      kind === 'crystal_beetle' ||
      kind === 'crag_raptor' ||
      kind === 'boss' ||
      kind === 'ultra'
    );
  }

  /**
   * Feed one event into the quest log. A completed quest pays biomass — the same
   * currency the upgrades cost — and finishing all twelve ends the run in victory.
   */
  private advanceQuest(metric: QuestMetric, amount = 1): void {
    const res = advanceQuests(this.questLog, metric, amount);
    if (res.log !== this.questLog) this.questLog = res.log;
    if (res.completed.length === 0) return;

    for (const def of res.completed) {
      this.questBannerSeq += 1;
      this.questBanner = { seq: this.questBannerSeq, title: def.title, rewardBiomass: def.rewardBiomass };
      this.questBannerTimer = 5;
      this.spawnFloatingText(
        this.player.x,
        this.player.y,
        `QUEST COMPLETE · ${def.title} · +${def.rewardBiomass} Bio`,
        '#fde047',
        1.2,
        '★',
        'alert'
      );
    }
    if (res.rewardBiomass > 0) this.grantBiomass(res.rewardBiomass);
    this.emitHud();
    if (allQuestsComplete(this.questLog)) this.triggerVictory();
  }

  /** Affinity is earned by acting like that lineage; it gates what biomass can buy. */
  private grantAffinityPath(path: AffinityPath, amount: number): void {
    const next = grantAffinity(this.evolution, path, amount);
    if (next === this.evolution) return;
    this.evolution = next;
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.emitHud();
  }

  /** Records the biome the player is standing in, including the cavern and sky layers. */
  private trackBiomeDiscovery(): void {
    let biome: BiomeId;
    if (this.currentLayer === 'cavern') {
      biome = getCavernBiomeAt(this.player.x, this.player.y, this.seed, this.caveEntrances);
    } else {
      const skyZone = this.player.skyZone ?? 'surface';
      biome =
        skyZone === 'high_canopy'
          ? 'high_canopy'
          : skyZone === 'sky_ledges'
            ? 'sky_ledges'
            : getBiomeAt(this.player.x, this.player.y, this.seed);
    }
    const firstThisRun = !this.runBiomesDiscovered.has(biome);
    const firstEver = !this.biomesDiscovered.includes(biome);
    if (!firstThisRun && !firstEver) return;

    if (firstThisRun) {
      this.runBiomesDiscovered.add(biome);
      this.advanceQuest('biomesDiscovered', 1);
    }
    if (firstEver) {
      this.biomesDiscovered = [...this.biomesDiscovered, biome];
      this.saveBiomesDiscovered(this.biomesDiscovered);
      this.spawnFloatingText(
        this.player.x,
        this.player.y,
        `NEW BIOME · ${getBiomeDisplayName(biome)}`,
        '#67e8f9',
        1.2,
        '🌿',
        'alert'
      );
    }
    this.emitHud();
  }
  private buildRunSummary(outcome: RunSummary['outcome']): RunSummary {
    const biomeId = this.getPlayerBiomeId();
    const completion = questCompletion(this.questLog);
    return {
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      day: calculateDayNumber(this.elapsedSec),
      kills: this.kills,
      elapsedSec: Math.round(this.elapsedSec),
      biomeName: getBiomeDisplayName(biomeId),
      hatchlingsHatched: this.hatchlingsHatched,
      causeOfDeath: outcome === 'ascension' ? 'Ascended' : this.lastDamageSource,
      outcome,
      questsCompleted: completion.completed,
      biomesDiscovered: this.biomesDiscovered.length,
      lifeStage: this.lifeStage,
      formChain: this.formChain.map((id) => STAGE_FORMS[id].name),
    };
  }

  private triggerVictory(): void {
    if (this.victoryTriggered || this.phase !== 'playing') return;
    this.victoryTriggered = true;
    this.ascensions += 1;
    this.saveAscensions(this.ascensions);
    this.trauma = 1;
    this.audio.playRoar();
    this.audio.playHatch();
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const spd = 120 + Math.random() * 180;
      this.spawnParticle({
        x: this.player.x,
        y: this.player.y,
        z: 24,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 90 + Math.random() * 130,
        size: 4 + Math.random() * 4,
        color: i % 2 === 0 ? '#fde047' : '#67e8f9',
        alpha: 1,
        maxLife: 1.1,
        gravity: 90,
        kind: 'spark',
      });
    }
    this.setPhase('victory', this.buildRunSummary('ascension'));
  }

  /** Victory is a milestone, not a dead end: the player can walk back into the run. */
  public resumeAfterVictory(): void {
    if (this.phase !== 'victory') return;
    this.clearInputState();
    this.setPhase('playing');
    this.requestPointerLock();
  }

  public getAscensions(): number {
    return this.ascensions;
  }

  /**
   * Test hook, only reachable from URL parameters on the game screen:
   * hands the run a pile of lineage affinity so the gated upgrades can be tried out.
   */
  public debugGrantAffinity(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    for (const path of ['thermal', 'mobility', 'brood'] as AffinityPath[]) {
      this.grantAffinityPath(path, Math.floor(amount));
    }
  }

  /**
   * Test hook, only reachable from URL parameters: marks the first N trials done so
   * the panel, the rewards and the ascension ending can be seen without a long run.
   */
  public debugCompleteTrials(count: number): void {
    if (!Number.isFinite(count) || count <= 0) return;
    const target = Math.min(QUEST_TOTAL, Math.floor(count));
    const next: QuestLog = { ...this.questLog };
    let done = 0;
    for (const category of QUEST_CATEGORIES) {
      for (const def of chainQuests(category)) {
        if (done >= target) break;
        next[def.id] = { id: def.id, progress: def.target, completed: true };
        done += 1;
      }
    }
    this.questLog = next;
    this.emitHud();
    if (allQuestsComplete(this.questLog)) this.triggerVictory();
  }

  private notifyUpgradeBlocked(reason: UpgradeBlockReason | null): void {
    if (!reason) return;
    const p = this.player;
    if (reason === 'affinity') {
      this.spawnFloatingText(p.x, p.y, 'Needs more lineage affinity', '#a78bfa', 1.0);
    } else if (reason === 'lineage') {
      this.spawnFloatingText(p.x, p.y, 'Lineage closed — one apex per run', '#f87171', 1.05);
    } else if (reason === 'biomass') {
      this.spawnFloatingText(p.x, p.y, 'Not enough biomass', '#fbbf24', 0.95);
    }
  }

  /** The evolve payoff: a full heal, a burst, a beat of invulnerability and a camera kick. */
  private playMetamorphosisPayoff(form: EvolvedForm): void {
    const p = this.player;
    p.hp = p.maxHp;
    p.ghostHp = p.maxHp;
    p.invulnTimer = Math.max(p.invulnTimer, 1.8);
    this.trauma = Math.min(1, this.trauma + 0.9);
    this.audio.playHatch();
    this.audio.playRoar();
    this.emitAcousticRipple(p.x, p.y, 620, 100, '#fde047', true, p.angle, p.altZ2D);
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      const spd = 90 + Math.random() * 210;
      this.spawnParticle({
        x: p.x,
        y: p.y,
        z: 20,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 70 + Math.random() * 150,
        size: 3 + Math.random() * 4,
        color: i % 3 === 0 ? '#fde047' : i % 3 === 1 ? '#67e8f9' : '#f472b6',
        alpha: 1,
        maxLife: 0.9,
        gravity: 110,
        kind: 'spark',
      });
    }
    this.spawnFloatingText(p.x, p.y, `METAMORPHOSIS · ${getEvolvedFormName(form)}`, '#fde047', 1.5, '⚡', 'alert');
  }

  public purchaseEvolutionUpgrade(id: EvolutionUpgradeId): boolean {
    const res = purchaseUpgrade(this.evolution, this.biomass, id);
    if (!res.purchased) {
      this.notifyUpgradeBlocked(res.blockedReason);
      return false;
    }

    const prevForm = resolveEvolvedForm(this.evolution);
    this.evolution = res.nextState;
    this.biomass = res.nextBiomass;
    this.upgradesPurchased += 1;

    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    const stageDef = getLifeStageDef(this.lifeStage);
    const nextMaxHp = Math.max(1, stageDef.hpBase + matStats.maxHpBonus);
    if (nextMaxHp > this.player.maxHp) {
      const gained = nextMaxHp - this.player.maxHp;
      this.player.maxHp = nextMaxHp;
      this.player.hp = clamp(this.player.hp + gained, 0, this.player.maxHp);
      this.player.ghostHp = Math.max(this.player.ghostHp, this.player.hp);
    }
    this.player.radius = 21 * matStats.radiusMultiplier * stageDef.radiusScale;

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
    if (res.newlyUnlockedForm) {
      this.playMetamorphosisPayoff(res.newlyUnlockedForm);
      this.advanceQuest('apexReached', 1);
    } else if (newForm !== prevForm && newForm !== 'base') {
      this.spawnFloatingText(this.player.x, this.player.y, `APEX: ${getEvolvedFormName(newForm)}!`, '#fde047', 1.3, '⚡');
    } else {
      this.spawnFloatingText(this.player.x, this.player.y, 'Evolved!', '#67e8f9', 1.15);
    }
    this.advanceQuest('upgradesPurchased', 1);
    this.checkLifecycleGrowth();
    this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
    this.emitHud();
    return true;
  }

  public setActiveEvolvedForm(form: EvolvedForm): void {
    if (!canActivateForm(this.evolution, form)) return;
    this.evolution = { ...this.evolution, activeForm: form };
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    this.player.radius = 21 * matStats.radiusMultiplier * getLifeStageDef(this.lifeStage).radiusScale;
    this.rebuildPlayer3DRigs();
    this.checkLifecycleGrowth();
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
    if (!stageCanUse(this.lifeStage, 'buildNest')) {
      this.spawnFloatingText(this.player.x, this.player.y, 'Nest building needs a Matriarch', '#a78bfa', 0.95);
      return;
    }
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
      hatchMultiplier:
        this.currentLayer === 'cavern'
          ? 2.4
          : preview.highVantage
            ? 2.1
            : preview.suitability === 'open'
              ? 2.5
              : 1.8,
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
      layer: this.currentLayer,
      sheltered: this.currentLayer === 'cavern',
      highVantage: Boolean(preview.highVantage),
      altZ2D: preview.altZ2D,
    };

    this.nestBuildMode = false;
    this.nestPreview = null;
    this.audio.playNestClaim();
    this.emitAcousticRipple(preview.x, preview.y, 260, 58, '#5eead4');
    this.spawnFloatingText(
      preview.x,
      preview.y,
      this.currentLayer === 'cavern'
        ? 'Sheltered Cavern Nest Built!'
        : preview.highVantage
          ? 'High Vantage Sky Nest Built!'
          : `${getNestSuitabilityName(preview.suitability)} Nest Built!`,
      '#5eead4',
      1.18,
      '🪺'
    );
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

  private loadBiomesDiscovered(): BiomeId[] {
    try {
      const raw = localStorage.getItem(BIOMES_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((id): id is BiomeId => BIOME_IDS.includes(id as BiomeId));
    } catch {
      return [];
    }
  }

  private saveBiomesDiscovered(list: BiomeId[]): void {
    try {
      localStorage.setItem(BIOMES_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }

  private loadAscensions(): number {
    try {
      const raw = localStorage.getItem(ASCENSION_STORAGE_KEY);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    } catch {
      return 0;
    }
  }

  private saveAscensions(val: number): void {
    try {
      localStorage.setItem(ASCENSION_STORAGE_KEY, String(Math.floor(val)));
    } catch {
      // ignore
    }
  }

  private loadArchiveRead(): string[] {
    try {
      const raw = localStorage.getItem(ARCHIVE_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const known = new Set(ARCHIVE_ENTRIES.map((entry) => entry.id));
      return parsed.filter((id): id is string => typeof id === 'string' && known.has(id));
    } catch {
      return [];
    }
  }

  private saveArchiveRead(read: string[]): void {
    try {
      localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(read));
    } catch {
      // ignore
    }
  }

  /** The lab terminal the player is close enough to read, if any. */
  private updateNearbyLog(): void {
    const p = this.player;
    let found: WorldProp | null = null;
    for (const chunk of this.getActiveLayerChunks()) {
      for (const prop of chunk.props) {
        if (prop.kind !== 'lab_console' || !prop.logId) continue;
        if (Math.hypot(prop.x - p.x, prop.y - p.y) <= prop.radius + 88) {
          found = prop;
          break;
        }
      }
      if (found) break;
    }
    if (found !== this.nearbyLogProp) {
      this.nearbyLogProp = found;
      this.emitHud();
    }
  }

  /** Reads the terminal the player is standing at and opens it in the archive. */
  public readNearbyLog(): boolean {
    const prop = this.nearbyLogProp;
    if (!prop?.logId) return false;
    const entry = getArchiveEntry(prop.logId);
    if (!entry) return false;
    const before = this.archiveRead.length;
    this.archiveRead = readArchiveEntry(this.archiveRead, prop.logId);
    if (this.archiveRead.length !== before) {
      this.saveArchiveRead(this.archiveRead);
      this.audio.playNestClaim();
      this.spawnFloatingText(
        this.player.x,
        this.player.y,
        `ARCHIVE · ${entry.title}`,
        '#67e8f9',
        1.1,
        '📄',
        'alert'
      );
    }
    this.emitHud();
    this.callbacks.onArchiveLog?.(prop.logId);
    return true;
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

    this.skyChunkGroups.forEach((g) => {
      this.scene.remove(g);
      disposeObject3D(g);
    });
    this.skyChunkGroups.clear();

    this.cavernFloorMeshes.forEach((m) => {
      this.scene.remove(m);
      m.geometry.dispose();
    });
    this.cavernFloorMeshes.clear();

    this.cavernCeilingMeshes.forEach((m) => {
      this.scene.remove(m);
      m.geometry.dispose();
    });
    this.cavernCeilingMeshes.clear();

    this.cavernClutterGroups.forEach((g) => {
      this.scene.remove(g);
      disposeObject3D(g);
    });
    this.cavernClutterGroups.clear();

    for (const g of this.sinkholeMeshes) {
      this.scene.remove(g);
      disposeObject3D(g);
    }
    this.sinkholeMeshes = [];

    for (const g of this.cavernExitMeshes) {
      this.scene.remove(g);
      disposeObject3D(g);
    }
    this.cavernExitMeshes = [];

    this.echoBeacons.forEach((m) => {
      this.scene.remove(m);
      (m.material as THREE.Material).dispose();
    });
    this.echoBeacons.clear();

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

    this.eggMeshes.forEach((h) => {
      this.scene.remove(h.root);
      h.dispose();
    });
    this.eggMeshes.clear();

    for (const burst of this.hatchedEggBursts) {
      this.scene.remove(burst.handle.root);
      burst.handle.dispose();
    }
    this.hatchedEggBursts = [];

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
    this.questLog = createQuestLog();
    this.questBanner = null;
    this.questBannerTimer = 0;
    this.runBiomesDiscovered = new Set<BiomeId>();
    this.upgradesPurchased = 0;
    this.mobilityDistanceAccum = 0;
    this.wingFlapCooldown = 0;
    this.wingFlapAnim = 0;
    this.nearbyLogProp = null;
    this.siteResidentsSpawned = false;
    this.residentChatCooldown = 0;
    this.campSpawned = false;
    this.campDiscovery = false;
    this.campHumanVoiceCooldown = 0;
    this.campStreamsRun = 0;
    this.campRecTimer = 0;
    this.liveStreamState = null;
    this.bossAttackCycle = 0;
    this.labVoiceTimer = 1.2;
    this.biomeCheckTimer = 0;
    this.victoryTriggered = false;
    this.lastPlayerX = 0;
    this.lastPlayerY = 0;
    this.thermalAffinityTicks = 0;
    this.kills = 0;
    this.hatchlingsHatched = 0;
    this.lastDamageSource = 'Jungle Predators';
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.spawnTimer = 3.2;
    this.skyEnemySpawnTimer = 5.0;
    this.alertLevel = 0;
    this.hunterSquadCooldown = 18;
    this.bossSpawnTimer = 85;
    this.ultraSpawned = false;
    this.primeKilledAt = null;
    this.lastHurtAt = -999;
    this.regenerating = false;
    this.regenPerSec = 0;
    this.slashAnimTimer = 0;
    this.recentEggLayTimer = 0;
    this.sacBirthFlashTimer = 0;
    this.sacBirthFlashMode = null;
    this.currentLayer = 'surface';
    this.caveBlend = 0;
    this.skyBlend = 0;
    this.windGustTimer = 0;
    this.windGustCooldown = 12;
    this.windGustActive = false;
    this.tunnelTransition = null;
    this.portalCooldown = 0;
    this.echoPulseTimer = 0;
    this.caveEntrances = getCaveEntrances(newSeed);
    this.chunks.clear();
    this.activeChunks = [];
    this.skyChunks.clear();
    this.activeSkyChunks = [];
    this.cavernChunks.clear();
    this.activeCavernChunks = [];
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
    this.cavernAcidCraters = [];

    this.clearAllSceneEntities();
    this.rebuildPlayer3DRigs();

    for (const entrance of this.caveEntrances) {
      const surfY = getTerrainHeight2D(entrance.surfaceX, entrance.surfaceY, this.seed) * WORLD_SCALE;
      const sinkholeGroup = buildSinkholeSurface3D(entrance, surfY, this.groundTextures);
      this.scene.add(sinkholeGroup);
      this.sinkholeMeshes.push(sinkholeGroup);

      const cavY = getCavernFloorHeightMeters(entrance.cavernX, entrance.cavernY, this.seed, this.caveEntrances);
      const exitGroup = buildCavernExitRamp3D(entrance, cavY, this.groundTextures);
      exitGroup.visible = false;
      this.scene.add(exitGroup);
      this.cavernExitMeshes.push(exitGroup);
    }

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
      sacTransferStage: 'idle',
      sacTransferProgress: 0,
      sacTransferMode: null,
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
      altZ2D: getTerrainHeight2D(0, 0, newSeed),
      isGliding: false,
      inUpdraft: false,
      inOverhang: false,
      skyZone: 'surface',
    };

    this.ensureChunksAround(0, 0);
    this.spawnEnemyAtRing(480, 'stalker');
    this.spawnEnemyAtRing(560, 'stalker');

    // One revenant dodo already pottering around the perimeter post near the clearing.
    const perimeter = getPerimeterLocation(this.seed);
    this.spawnEnemyAtRing(0, 'dodo', perimeter.x + 120, perimeter.y + 95);

    // Every run starts as an egg in the clearing.
    this.lifeStage = 'egg';
    this.lifeForm = null;
    this.pendingChoice = null;
    this.formChain = [];
    this.biomassEarned = 0;
    this.eggHatchTimer = EGG_HATCH_SECONDS;
    this.eggAge = 0;
    this.removeEggMesh();
    this.applyStageStats(true);
    this.rebuildPlayer3DRigs();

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
    this.cavernFloorMat.dispose();
    this.cavernCeilingMat.dispose();
    this.echoBeaconGeo.dispose();
    if (this.cloudBank) {
      this.scene.remove(this.cloudBank.group);
      disposeObject3D(this.cloudBank.group);
    }
    this.scene.remove(this.playerCavernLight);
    this.textures.dispose();
    this.pmremEnvTex?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    this.audio.dispose();
  }

  private getPlayerBiomeId(): BiomeId {
    if (this.currentLayer === 'cavern') {
      return getCavernBiomeAt(this.player.x, this.player.y, this.seed, this.caveEntrances);
    }
    if (this.player?.skyZone === 'sky_ledges') return 'sky_ledges';
    if (this.player?.skyZone === 'high_canopy') return 'high_canopy';
    return getBiomeAt(this.player.x, this.player.y, this.seed);
  }

  private syncAmbient(dt: number): void {
    const biomeId = this.getPlayerBiomeId();
    this.audio.updateAmbient(dt, {
      biomeId,
      weatherKind: this.currentLayer === 'cavern' ? 'clear' : this.activeWeatherVisual,
      weatherIntensity: this.currentLayer === 'cavern' ? 0 : this.weatherIntensity,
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

    if (this.phase === 'playing' && this.viewMode === 'third') {
      if (code === 'Equal' || code === 'NumpadAdd' || code === 'BracketRight') {
        e.preventDefault();
        this.adjustThirdPersonZoom(-0.22);
        return;
      }
      if (code === 'Minus' || code === 'NumpadSubtract' || code === 'BracketLeft') {
        e.preventDefault();
        this.adjustThirdPersonZoom(0.22);
        return;
      }
      if (code === 'Digit0' || code === 'Numpad0') {
        e.preventDefault();
        this.resetThirdPersonZoom();
        return;
      }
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

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing' || this.modalFrozen || this.viewMode !== 'third') return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (Math.abs(e.deltaY) < 0.01) return;
    e.preventDefault();
    const step = Math.sign(e.deltaY) * clamp(Math.abs(e.deltaY) * 0.0022, 0.1, 0.38);
    this.adjustThirdPersonZoom(step);
  };

  private attachEvents(): void {
    const canvas = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('wheel', this.onWheel, { passive: false });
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
    window.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);

    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
  }

  private getActiveLayerChunks(): Array<{ props: WorldProp[]; pickups: PickupItem[] }> {
    if (this.currentLayer === 'cavern') return this.activeCavernChunks;
    return [...this.activeChunks, ...this.activeSkyChunks];
  }

  private ensureChunksAround(wx: number, wy: number): void {
    const pcx = Math.floor(wx / CHUNK_SIZE);
    const pcy = Math.floor(wy / CHUNK_SIZE);
    const active: WorldChunk[] = [];
    const activeSky: SkyChunkData[] = [];
    const activeCavern: Array<{ props: WorldProp[]; pickups: PickupItem[] }> = [];
    const activeKeys = new Set<string>();
    const showSurface = this.currentLayer === 'surface' || this.tunnelTransition !== null;
    const showCavern = this.currentLayer === 'cavern' || this.tunnelTransition !== null;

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

        let surfMesh = this.terrainMeshes.get(key);
        if (!surfMesh) {
          surfMesh = buildTerrainChunkMesh(cx, cy, this.seed, this.groundMat, this.acidCraters);
          this.scene.add(surfMesh);
          this.terrainMeshes.set(key, surfMesh);
        }
        surfMesh.visible = showSurface;

        let clutter = this.clutterGroups.get(key);
        if (!clutter) {
          clutter = buildChunkClutter3D(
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
            this.isSoftwareGl,
            this.acidCraters
          );
          this.scene.add(clutter);
          this.clutterGroups.set(key, clutter);
        }
        clutter.visible = showSurface;

        let skyChunk = this.skyChunks.get(key);
        if (!skyChunk) {
          skyChunk = generateSkyChunk(cx, cy, this.seed, () => this.nextEntityId++);
          this.skyChunks.set(key, skyChunk);
        }
        activeSky.push(skyChunk);

        let skyGroup = this.skyChunkGroups.get(key);
        if (!skyGroup) {
          skyGroup = buildSkyChunkGroup3D(
            skyChunk,
            this.groundTextures,
            this.textures.bark,
            this.textures.barkBump,
            this.textures.foliage,
            this.textures.foliageRough,
            this.seed,
            this.isSoftwareGl
          );
          this.scene.add(skyGroup);
          this.skyChunkGroups.set(key, skyGroup);
        }
        skyGroup.visible = showSurface;

        let cavChunk = this.cavernChunks.get(key);
        if (!cavChunk) {
          cavChunk = generateCavernChunk(
            cx,
            cy,
            this.seed,
            () => this.nextEntityId++,
            this.caveEntrances
          );
          this.cavernChunks.set(key, cavChunk);
        }
        activeCavern.push(cavChunk);

        let cavFloor = this.cavernFloorMeshes.get(key);
        let cavCeil = this.cavernCeilingMeshes.get(key);
        if (!cavFloor || !cavCeil) {
          const built = buildCavernChunkMeshes(
            cx,
            cy,
            this.seed,
            this.cavernFloorMat,
            this.cavernCeilingMat,
            this.caveEntrances,
            this.cavernAcidCraters
          );
          cavFloor = built.floorMesh;
          cavCeil = built.ceilingMesh;
          this.scene.add(cavFloor);
          this.scene.add(cavCeil);
          this.cavernFloorMeshes.set(key, cavFloor);
          this.cavernCeilingMeshes.set(key, cavCeil);
        }
        cavFloor.visible = showCavern;
        cavCeil.visible = showCavern;

        let cavClutter = this.cavernClutterGroups.get(key);
        if (!cavClutter) {
          cavClutter = buildCavernClutter3D(
            cx,
            cy,
            this.seed,
            this.groundTextures,
            this.caveEntrances,
            this.isSoftwareGl
          );
          this.scene.add(cavClutter);
          this.cavernClutterGroups.set(key, cavClutter);
        }
        cavClutter.visible = showCavern;
      }
    }

    for (const g of this.sinkholeMeshes) g.visible = showSurface;
    for (const g of this.cavernExitMeshes) g.visible = showCavern;
    if (this.cloudBank) this.cloudBank.group.visible = showSurface;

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
    for (const [key, skyG] of this.skyChunkGroups.entries()) {
      if (!activeKeys.has(key)) {
        this.scene.remove(skyG);
        disposeObject3D(skyG);
        this.skyChunkGroups.delete(key);
      }
    }
    for (const [key, mesh] of this.cavernFloorMeshes.entries()) {
      if (!activeKeys.has(key)) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        this.cavernFloorMeshes.delete(key);
      }
    }
    for (const [key, mesh] of this.cavernCeilingMeshes.entries()) {
      if (!activeKeys.has(key)) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        this.cavernCeilingMeshes.delete(key);
      }
    }
    for (const [key, clutter] of this.cavernClutterGroups.entries()) {
      if (!activeKeys.has(key)) {
        this.scene.remove(clutter);
        disposeObject3D(clutter);
        this.cavernClutterGroups.delete(key);
      }
    }

    this.activeChunks = active;
    this.activeSkyChunks = activeSky;
    this.activeCavernChunks = activeCavern;
  }

  private getLayerGroundHeight2D(wx: number, wy: number, layer: WorldLayer = this.currentLayer): number {
    if (layer === 'cavern') {
      const base = getCavernFloorHeight2D(wx, wy, this.seed, this.caveEntrances);
      return this.cavernAcidCraters.length > 0 ? base - getCraterOffset2D(wx, wy, this.cavernAcidCraters) : base;
    }
    const base = getTerrainHeight2D(wx, wy, this.seed);
    return this.acidCraters.length > 0 ? base - getCraterOffset2D(wx, wy, this.acidCraters) : base;
  }

  private getEffectiveSurfaceSupport2D(wx: number, wy: number, refFootZ2D: number): number {
    const base = this.getLayerGroundHeight2D(wx, wy, 'surface');
    const skySup = sampleSkySupportAt(wx, wy, refFootZ2D, this.activeSkyChunks, 26);
    return skySup.supported ? Math.max(base, skySup.deckZ2D) : base;
  }

  private getGroundHeight2D(wx: number, wy: number): number {
    if (this.tunnelTransition) {
      const tr = this.tunnelTransition;
      const s = tr.progress * tr.progress * (3 - 2 * tr.progress);
      const t = tr.toLayer === 'cavern' ? s : 1 - s;
      return lerp(this.getLayerGroundHeight2D(wx, wy, 'surface'), this.getLayerGroundHeight2D(wx, wy, 'cavern'), t);
    }
    return this.getLayerGroundHeight2D(wx, wy, this.currentLayer);
  }

  private getGroundHeightMeters(wx: number, wy: number, layer?: WorldLayer): number {
    if (layer !== undefined) {
      return this.getLayerGroundHeight2D(wx, wy, layer) * WORLD_SCALE;
    }
    return this.getGroundHeight2D(wx, wy) * WORLD_SCALE;
  }

  private raycastTerrainHeightMeters = (wxM: number, wzM: number): number => {
    const wx2D = wxM / WORLD_SCALE;
    const wy2D = wzM / WORLD_SCALE;
    if (this.tunnelTransition) {
      return this.getGroundHeightMeters(wx2D, wy2D);
    }
    if (this.currentLayer === 'surface' && this.activeSkyChunks.length > 0) {
      const refZ = this.player?.altZ2D ?? this.getLayerGroundHeight2D(wx2D, wy2D, 'surface');
      const skySup = sampleSkySupportAt(wx2D, wy2D, refZ, this.activeSkyChunks, 26);
      const surfZ = this.getLayerGroundHeight2D(wx2D, wy2D, 'surface');
      if (skySup.supported && skySup.deckZ2D >= surfZ && Math.abs(refZ - skySup.deckZ2D) < 55) {
        return skySup.deckZ2D * WORLD_SCALE;
      }
    }
    const cx = Math.floor(wx2D / CHUNK_SIZE);
    const cy = Math.floor(wy2D / CHUNK_SIZE);
    const meshMap = this.currentLayer === 'cavern' ? this.cavernFloorMeshes : this.terrainMeshes;
    const chunkMesh = meshMap.get(`${cx},${cy}`);
    if (chunkMesh) {
      _rayOrigin.set(wxM, this.currentLayer === 'cavern' ? -15 : 60, wzM);
      _raycaster.set(_rayOrigin, _rayDown);
      const hits = _raycaster.intersectObject(chunkMesh, false);
      if (hits.length > 0) {
        return hits[0].point.y;
      }
    }
    return this.getGroundHeightMeters(wx2D, wy2D);
  };

  private findNearbyCaveEntrance(): { entrance: CaveEntrance; dist: number } | null {
    const p = this.player;
    let best: { entrance: CaveEntrance; dist: number } | null = null;
    for (const e of this.caveEntrances) {
      const tx = this.currentLayer === 'surface' ? e.surfaceX : e.cavernX;
      const ty = this.currentLayer === 'surface' ? e.surfaceY : e.cavernY;
      const d = Math.hypot(p.x - tx, p.y - ty);
      if (d <= SINKHOLE_TRIGGER_RADIUS && (!best || d < best.dist)) {
        best = { entrance: e, dist: d };
      }
    }
    return best;
  }

  public enterNearbyCaveTunnel(): boolean {
    if (this.phase !== 'playing' || this.tunnelTransition || this.portalCooldown > 0) return false;
    const nearby = this.findNearbyCaveEntrance();
    if (!nearby) return false;

    const toLayer: WorldLayer = this.currentLayer === 'surface' ? 'cavern' : 'surface';
    this.tunnelTransition = { entrance: nearby.entrance, toLayer, progress: 0 };
    if (toLayer === 'cavern') this.advanceQuest('cavernVisited', 1);
    this.nestBuildMode = false;
    this.nestPreview = null;
    this.player.isBreathing = false;
    this.audio.playNestClaim();
    this.emitHud();
    return true;
  }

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

    // An evolution choice pauses the run: the world holds while the form is picked.
    if (this.pendingChoice) {
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      this.justPressed.clear();
      this.mouseLeftBuffered = 0;
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover' || this.phase === 'victory') {
      if (this.phase === 'gameover' || this.phase === 'victory') {
        this.updateParticles(dt);
        this.updateFloatingTexts(dt);
      }
      this.justPressed.clear();
      return;
    }

    // Quest, biome and lineage bookkeeping (cheap, a few times a second)
    this.biomeCheckTimer -= dt;
    if (this.biomeCheckTimer <= 0) {
      this.biomeCheckTimer = 0.4;
      this.trackBiomeDiscovery();
      this.updateNearbyLog();
      this.updateSiteResidents();
      this.updateCampSpawn();
      this.updateLabVoices(0.4);
      if (this.currentLayer === 'surface' && (this.player.skyZone ?? 'surface') !== 'surface') {
        this.advanceQuest('skyVisited', 1);
      }
    }
    if (this.questBannerTimer > 0) {
      this.questBannerTimer -= dt;
      if (this.questBannerTimer <= 0) {
        this.questBanner = null;
        this.emitHud();
      }
    }
    const prevX = this.lastPlayerX;
    const prevY = this.lastPlayerY;
    this.lastPlayerX = this.player.x;
    this.lastPlayerY = this.player.y;
    const travelled = Math.hypot(this.player.x - prevX, this.player.y - prevY);
    if (travelled > 0 && travelled < 240) {
      this.mobilityDistanceAccum += travelled;
      while (this.mobilityDistanceAccum >= 700) {
        this.mobilityDistanceAccum -= 700;
        this.grantAffinityPath('mobility', 1);
      }
    }

    this.player.hitFlash = Math.max(0, this.player.hitFlash - dt);
    this.player.ghostHp = lerp(this.player.ghostHp, this.player.hp, Math.min(1, dt * 3.5));
    this.slashAnimTimer = Math.max(0, this.slashAnimTimer - dt);

    for (const chunk of this.getActiveLayerChunks()) {
      for (const prop of chunk.props) {
        if (prop.hitFlash > 0) prop.hitFlash = Math.max(0, prop.hitFlash - dt);
        if (prop.echoHighlightTimer && prop.echoHighlightTimer > 0) {
          prop.echoHighlightTimer = Math.max(0, prop.echoHighlightTimer - dt);
        }
      }
      for (const pk of chunk.pickups) {
        if (pk.echoHighlightTimer && pk.echoHighlightTimer > 0) {
          pk.echoHighlightTimer = Math.max(0, pk.echoHighlightTimer - dt);
        }
      }
    }
    for (const en of this.enemies) {
      if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);
      if (en.echoHighlightTimer && en.echoHighlightTimer > 0) {
        en.echoHighlightTimer = Math.max(0, en.echoHighlightTimer - dt);
      }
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
    this.updateCampSystem(dt);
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
    dirAngle?: number,
    altZ2D?: number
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
      altZ2D,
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
    const inCavern = this.currentLayer === 'cavern';
    const refZ = p.altZ2D ?? this.getGroundHeight2D(tx, ty);
    const targetZ = inCavern
      ? this.getLayerGroundHeight2D(tx, ty, 'cavern')
      : this.getEffectiveSurfaceSupport2D(tx, ty, refZ);
    const surfZ = this.getLayerGroundHeight2D(tx, ty, 'surface');
    const inSky = !inCavern && getHighAltitudeZone(targetZ - surfZ) !== 'surface';

    const props: WorldProp[] = [];
    for (const c of this.getActiveLayerChunks()) {
      for (const prop of c.props) {
        if (inCavern) {
          props.push(prop);
        } else {
          const propZ = prop.altZ2D ?? this.getLayerGroundHeight2D(prop.x, prop.y, 'surface');
          if (Math.abs(propZ - targetZ) < 110) {
            props.push(prop);
          }
        }
      }
    }

    const preview = evaluateNestSite(tx, ty, props, true, inCavern, inSky);
    preview.altZ2D = targetZ;
    if (inCavern && sampleCavernField(tx, ty, this.seed, this.caveEntrances).openness < 0.16) {
      preview.valid = false;
      preview.detail = 'Too Close to Cavern Rock Wall';
    } else if (inSky && !getSkyPlatformNestBounds(tx, ty, targetZ, this.activeSkyChunks)) {
      preview.valid = false;
      preview.detail = 'Move onto Wide Sky Plateau / Ledge';
    }
    this.nestPreview = preview;
  }

  private updateProps(dt: number): void {
    for (const chunk of this.getActiveLayerChunks()) {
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

    n.scentAlertOutside = Math.max(0, n.scentAlertOutside - dt);
    if ((n.layer ?? 'surface') !== this.currentLayer) {
      n.playerInside = false;
      p.inNest = false;
      n.canopyAlpha = lerp(n.canopyAlpha, 0.62, Math.min(1, dt * 6));
      return;
    }

    const nZ = n.altZ2D ?? this.getGroundHeight2D(n.x, n.y);
    const pZ = p.altZ2D ?? this.getGroundHeight2D(p.x, p.y);
    const dist = Math.hypot(p.x - n.x, p.y - n.y);
    const inside = dist <= n.radius - 6 && Math.abs(pZ - nZ) < 110;
    n.playerInside = inside;
    p.inNest = inside;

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
    this.sacBirthFlashTimer = Math.max(0, this.sacBirthFlashTimer - dt);
    if (this.sacBirthFlashTimer <= 0) {
      this.sacBirthFlashMode = null;
    }
    this.mouseLeftBuffered = Math.max(0, this.mouseLeftBuffered - dt);
    this.portalCooldown = Math.max(0, this.portalCooldown - dt);
    this.echoPulseTimer = Math.max(0, this.echoPulseTimer - dt);
    this.wingFlapCooldown = Math.max(0, this.wingFlapCooldown - dt);
    this.wingFlapAnim = Math.max(0, this.wingFlapAnim - dt * 2.6);

    // The egg beat: no movement, no attacks, just hatching.
    if (this.lifeStage === 'egg') {
      p.vx = 0;
      p.vy = 0;
      p.velZ = 0;
      p.elev = 0;
      p.isBreathing = false;
      p.isLeaping = false;
      p.isGliding = false;
      p.slashCooldown = 0;
      p.gaitPhase += dt * 0.6;
      p.tailPhase += dt * 0.5;
      this.updateEggStage(dt);
      return;
    }

    // The pupation: immobile and shelled, and now able to lay a brood clutch before it bursts.
    if (this.lifeStage === 'cocoon') {
      p.vx = 0;
      p.vy = 0;
      p.velZ = 0;
      p.isBreathing = false;
      p.isLeaping = false;
      p.gaitPhase += dt * 0.4;
      if (this.justPressed.has('KeyE')) this.layBroodFromCocoon();
      this.cocoonTimer -= dt;
      if (this.cocoonTimer <= 0) this.enterLifeStage('nymph');
      return;
    }

    // Larval clinging: while the under-setae hold on, the worm does not walk.
    this.updateLatchPrompt();
    if (this.updateLatch(dt)) return;

    // Smooth continuous slope crawl between Surface sinkholes and Subterranean Cavern chambers
    if (this.tunnelTransition) {
      const tr = this.tunnelTransition;
      tr.progress = Math.min(1, tr.progress + dt / 1.05);
      const s = tr.progress * tr.progress * (3 - 2 * tr.progress);
      const sx = tr.toLayer === 'cavern' ? tr.entrance.surfaceX : tr.entrance.cavernX;
      const sy = tr.toLayer === 'cavern' ? tr.entrance.surfaceY : tr.entrance.cavernY;
      const ex = tr.toLayer === 'cavern' ? tr.entrance.cavernX : tr.entrance.surfaceX;
      const ey = tr.toLayer === 'cavern' ? tr.entrance.cavernY : tr.entrance.surfaceY;
      p.x = lerp(sx, ex, s);
      p.y = lerp(sy, ey, s);
      p.vx = 0;
      p.vy = 0;
      p.elev = 0;
      p.velZ = 0;
      p.onGround = true;
      p.isLeaping = false;
      p.isBreathing = false;
      p.isGliding = false;
      p.inUpdraft = false;
      p.inOverhang = false;
      p.skyZone = 'surface';
      p.altZ2D = this.getGroundHeight2D(p.x, p.y);
      const travelAngle = Math.atan2(ey - sy, ex - sx);
      p.angle = lerpAngle(p.angle, travelAngle, Math.min(1, dt * 8));
      p.bodyAngle = p.angle;
      p.pitch = lerp(p.pitch, tr.toLayer === 'cavern' ? -0.34 : 0.24, Math.min(1, dt * 5));
      p.gaitPhase += dt * 11;
      p.tailPhase += dt * 4;
      this.caveBlend = tr.toLayer === 'cavern' ? s : 1 - s;

      if (tr.progress >= 1) {
        this.currentLayer = tr.toLayer;
        this.portalCooldown = 1.8;
        this.tunnelTransition = null;
        this.caveBlend = this.currentLayer === 'cavern' ? 1 : 0;
        p.altZ2D = this.getGroundHeight2D(p.x, p.y);
        for (let i = 0; i < this.hatchlings.length; i++) {
          const h = this.hatchlings[i];
          h.layer = this.currentLayer;
          const ha = p.angle + Math.PI + (i - this.hatchlings.length * 0.5) * 0.4;
          h.x = p.x + Math.cos(ha) * 44;
          h.y = p.y + Math.sin(ha) * 44;
          h.altZ2D = p.altZ2D;
        }
        this.ensureChunksAround(p.x, p.y);
        this.spawnFloatingText(
          p.x,
          p.y,
          this.currentLayer === 'cavern' ? 'Entered Subterranean Cavern' : 'Emerged onto Surface',
          '#22d3ee',
          1.15,
          '🕳️',
          'alert'
        );
        this.emitHud();
      }
      return;
    }

    const curAltZ = p.altZ2D ?? this.getGroundHeight2D(p.x, p.y);
    const curSurfZ = this.getLayerGroundHeight2D(p.x, p.y, this.currentLayer);

    // Check landmark zones around player (on active layer + altitude match)
    p.inAltar = false;
    p.inAcid = false;
    let nearThermalVent = false;
    for (const chunk of this.getActiveLayerChunks()) {
      for (const prop of chunk.props) {
        const propZ = prop.altZ2D ?? this.getLayerGroundHeight2D(prop.x, prop.y, this.currentLayer);
        if (Math.abs(propZ - curAltZ) > 105) continue;
        if (prop.kind === 'altar' && Math.hypot(p.x - prop.x, p.y - prop.y) <= prop.radius + 78) {
          p.inAltar = true;
        } else if (prop.kind === 'acid_pool' && Math.hypot(p.x - prop.x, p.y - prop.y) <= prop.radius + 10) {
          p.inAcid = true;
        } else if (prop.kind === 'geothermal_vent' && Math.hypot(p.x - prop.x, p.y - prop.y) <= prop.radius + 78) {
          nearThermalVent = true;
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

    if (nearThermalVent && !p.isBreathing) {
      p.thermal = clamp(p.thermal + 42 * dt, 0, p.maxThermal);
      if (p.hp < p.maxHp) {
        this.ventHealTick += dt;
        if (this.ventHealTick >= 0.45) {
          this.ventHealTick = 0;
          p.hp = clamp(p.hp + 2, 0, p.maxHp);
        }
      }
    }

    if (this.portalCooldown <= 0 && curAltZ - curSurfZ < 85) {
      const nearby = this.findNearbyCaveEntrance();
      if (nearby && (nearby.dist <= nearby.entrance.radius * 0.72 || this.justPressed.has('KeyU'))) {
        this.enterNearbyCaveTunnel();
        return;
      }
    }

    // Active Glacier Leap movement
    if (p.isLeaping) {
      p.leapTimer -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const leapProg = 1 - clamp(p.leapTimer / LEAP_DURATION, 0, 1);
      const supZ =
        this.currentLayer === 'surface'
          ? this.getEffectiveSurfaceSupport2D(p.x, p.y, curAltZ)
          : this.getLayerGroundHeight2D(p.x, p.y, 'cavern');
      p.elev = Math.sin(leapProg * Math.PI) * 58;
      p.altZ2D = supZ + p.elev;
      p.onGround = false;
      p.isGliding = false;
      p.gaitPhase += dt * 12;
      if (p.leapTimer <= 0) {
        p.isLeaping = false;
        p.elev = 0;
        p.altZ2D = supZ;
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

    let isBracingForDrop = false;
    if (p.eggLayTimer > 0) {
      p.eggLayTimer = Math.max(0, p.eggLayTimer - dt);
      const layProgress = 1 - p.eggLayTimer / Math.max(0.01, p.eggLayDuration);
      const is15sDualSac =
        this.appearance.abdomen.birthingSacEnabled && p.eggLayDuration >= SAC_BIRTH_DURATION - 0.1;
      if (is15sDualSac) {
        p.sacTransferMode = p.eggLayMode ?? 'drone';
        if (layProgress < 0.4) {
          p.sacTransferStage = 'transferring';
          p.sacTransferProgress = clamp(layProgress / 0.4, 0, 1);
        } else {
          p.sacTransferStage = 'birthing';
          p.sacTransferProgress = clamp((layProgress - 0.4) / 0.6, 0, 1);
        }
        isBracingForDrop = layProgress >= 0.78;
        if (layProgress >= 0.94 && !p.eggLaySpawned) {
          p.eggLaySpawned = true;
          this.spawnEggFromRearAbdomen(p.eggLayMode ?? 'drone', true);
        }
      } else {
        p.sacTransferStage = 'idle';
        p.sacTransferProgress = 0;
        p.sacTransferMode = null;
        isBracingForDrop = true;
        if (layProgress >= 0.72 && !p.eggLaySpawned) {
          p.eggLaySpawned = true;
          this.spawnEggFromRearAbdomen(p.eggLayMode ?? 'drone', false);
        }
      }
      if (p.eggLayTimer <= 0) {
        p.eggLayMode = null;
        p.sacTransferStage = 'idle';
        p.sacTransferProgress = 0;
        p.sacTransferMode = null;
      }
    }

    p.isSprinting = isMoving && !isBracingForDrop && (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight'));
    const hasWings = matStats.hasMonstrousWings && getLifeStageDef(this.lifeStage).body === 'matriarch';
    const weatherMods =
      this.currentLayer === 'cavern'
        ? { moveSpeedMultiplier: 1, rainTintAlpha: 0, visibilityFogAlpha: 0, label: 'Clear' }
        : getWeatherModifiers(this.activeWeatherVisual, this.weatherIntensity);
    const sprintMult = p.isSprinting ? 1.38 : 1.0;
    const glideMult = p.isGliding ? (hasWings ? WING_GLIDE_SPEED_MULT : 1.28) : 1.0;
    const baseSpeed =
      (p.isBreathing ? 210 : 275) *
      matStats.moveSpeedMultiplier *
      getLifeStageDef(this.lifeStage).speedScale *
      this.formStats().speed *
      sprintMult *
      glideMult;
    const netFactor = p.netSlowTimer > 0 ? 0.52 : 1.0;
    const layBraceFactor = isBracingForDrop ? 0.35 : 1.0;
    const moveSpeed = baseSpeed * (p.inOverhang ? 1.0 : weatherMods.moveSpeedMultiplier) * netFactor * layBraceFactor;

    p.vx = lerp(p.vx, ix * moveSpeed, Math.min(1, dt * 14));
    p.vy = lerp(p.vy, iy * moveSpeed, Math.min(1, dt * 14));

    const prevX = p.x;
    const prevY = p.y;
    const prevFootZ = p.altZ2D ?? this.getGroundHeight2D(prevX, prevY);
    const prevSupport =
      this.currentLayer === 'surface'
        ? this.getEffectiveSurfaceSupport2D(prevX, prevY, prevFootZ)
        : this.getLayerGroundHeight2D(prevX, prevY, 'cavern');

    let nextX = p.x + p.vx * dt;
    let nextY = p.y + p.vy * dt;

    // Highland wind gusts nudge exposed climbers/gliders when not sheltered under a sky overhang
    if (this.currentLayer === 'surface' && this.windGustActive && !p.inOverhang && (p.skyZone ?? 'surface') !== 'surface') {
      const gustScale = p.onGround ? 22 : 52;
      nextX += this.windGustDirX * gustScale * dt;
      nextY += this.windGustDirY * gustScale * dt;
    }

    const stepDist = Math.hypot(nextX - prevX, nextY - prevY);
    const nextSkySample =
      this.currentLayer === 'surface'
        ? sampleSkySupportAt(nextX, nextY, prevFootZ, this.activeSkyChunks, 26)
        : { supported: false, deckZ2D: 0, kind: null, platform: null };
    const nextSupport =
      this.currentLayer === 'surface'
        ? this.getEffectiveSurfaceSupport2D(nextX, nextY, prevFootZ)
        : this.getLayerGroundHeight2D(nextX, nextY, 'cavern');
    const upSlope = stepDist > 0.05 ? (nextSupport - prevSupport) / stepDist : 0;

    // Steep rocky cliff climbing requires Shift (Sprint/Climb) or airborne jump; sky ramps remain walkable
    const maxSlopeWalk = nextSkySample.kind === 'bridge' ? 1.25 : 0.48;
    if (upSlope > maxSlopeWalk && !p.isSprinting && p.elev <= 4) {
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

    // Vertical Jump, Thermal Updrafts, Canopy Glide & Gravity physics
    let footZ = p.onGround ? nextSupport : prevFootZ;

    if (this.justPressed.has('Space')) {
      if (matStats.leapUnlocked && p.leapCooldown <= 0 && (p.isSprinting || isMoving) && this.keysHeld.has('ShiftLeft')) {
        this.tryPerformLeap();
      } else if (p.onGround) {
        p.velZ = 205;
        p.onGround = false;
        footZ = Math.max(footZ, nextSupport + 1.5);
      } else if (hasWings && !p.inUpdraft && this.wingFlapCooldown <= 0) {
        // Wing beat: a fresh mid-air press drives the monstrous wings down for a burst of height.
        p.velZ = Math.max(p.velZ, WING_FLAP_IMPULSE);
        p.onGround = false;
        p.isGliding = false;
        this.wingFlapCooldown = WING_FLAP_COOLDOWN;
        this.wingFlapAnim = 1;
        this.audio.playWingFlap();
        this.emitAcousticRipple(p.x, p.y, 260, 70, '#fbbf24', false, undefined, footZ);
        for (let i = 0; i < 12; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnParticle({
            x: p.x + Math.cos(a) * 26,
            y: p.y + Math.sin(a) * 26,
            z: Math.max(6, footZ - curSurfZ + 10),
            vx: Math.cos(a) * 95,
            vy: Math.sin(a) * 95,
            vz: -18 + Math.random() * 34,
            size: 3 + Math.random() * 3,
            color: i % 2 === 0 ? '#fbbf24' : '#fb923c',
            alpha: 0.8,
            maxLife: 0.42,
            gravity: 45,
            kind: 'spark',
          });
        }
        this.spawnFloatingText(p.x, p.y, 'WING BEAT', '#fbbf24', 0.95, '🪽');
      }
    }

    const updraft =
      this.currentLayer === 'surface' ? sampleSkyUpdraftAt(p.x, p.y, footZ, this.activeSkyChunks) : null;
    p.inUpdraft = Boolean(updraft);
    if (updraft) {
      if (footZ < updraft.topZ2D - 14) {
        p.velZ = Math.max(p.velZ, updraft.strength * 0.72);
        p.velZ = lerp(p.velZ, updraft.strength, Math.min(1, dt * 6));
      } else {
        // Gentle buoyant hover near crest of updraft
        p.velZ = lerp(p.velZ, 18, Math.min(1, dt * 6));
      }
      p.onGround = false;
      p.isGliding = false;
      p.thermal = clamp(p.thermal + 10 * dt, 0, p.maxThermal);
      if (Math.random() < dt * 16) {
        const a = Math.random() * Math.PI * 2;
        this.spawnParticle({
          x: p.x + Math.cos(a) * 18,
          y: p.y + Math.sin(a) * 18,
          z: Math.max(8, footZ - curSurfZ + 12),
          vx: Math.cos(a + 1.2) * 32,
          vy: Math.sin(a + 1.2) * 32,
          vz: 140 + Math.random() * 90,
          size: 3.4,
          color: '#bae6fd',
          alpha: 0.75,
          maxLife: 0.48,
          gravity: -15,
          kind: 'circle',
        });
      }
    }

    const surfZAfter = this.getLayerGroundHeight2D(p.x, p.y, this.currentLayer);
    const heightAboveSurf = footZ - surfZAfter;
    // Monstrous Wings: a wing glide can start lower, sinks slower and runs faster than the canopy glide.
    const wingGlideMinHeight = hasWings ? WING_GLIDE_MIN_HEIGHT : 35;
    const wantGlide =
      !p.onGround &&
      !p.inUpdraft &&
      !p.isLeaping &&
      this.keysHeld.has('Space') &&
      p.velZ < 0 &&
      heightAboveSurf > wingGlideMinHeight;
    p.isGliding = wantGlide;

    const supportZ =
      this.currentLayer === 'surface'
        ? this.getEffectiveSurfaceSupport2D(p.x, p.y, footZ)
        : surfZAfter;

    if (!p.onGround || footZ > supportZ + 0.5) {
      if (!updraft) {
        p.velZ -= (wantGlide ? (hasWings ? WING_GLIDE_FALL_ACCEL : 190) : 490) * dt;
        if (wantGlide) {
          p.velZ = Math.max(p.velZ, hasWings ? -WING_GLIDE_MAX_FALL_SPEED : -85);
        }
      }
      footZ += p.velZ * dt;
      const postSupport =
        this.currentLayer === 'surface'
          ? this.getEffectiveSurfaceSupport2D(p.x, p.y, footZ)
          : this.getLayerGroundHeight2D(p.x, p.y, 'cavern');
      if (footZ <= postSupport && p.velZ <= 0) {
        footZ = postSupport;
        p.velZ = 0;
        p.onGround = true;
        p.isGliding = false;
      } else {
        p.onGround = false;
      }
    } else {
      footZ = supportZ;
      p.velZ = 0;
      p.onGround = true;
      p.isGliding = false;
    }

    p.altZ2D = footZ;
    p.elev = Math.max(0, footZ - supportZ);
    p.skyZone = this.currentLayer === 'surface' ? getHighAltitudeZone(footZ - surfZAfter) : 'surface';
    p.inOverhang =
      this.currentLayer === 'surface' ? isUnderSkyOverhang(p.x, p.y, footZ, this.activeSkyChunks) : false;

    // Obstacle, Cavern Rock Wall & Nest wall collision resolution (altitude-filtered)
    for (const chunk of this.getActiveLayerChunks()) {
      for (const prop of chunk.props) {
        if (!prop.solid) continue;
        const propZ = prop.altZ2D ?? this.getLayerGroundHeight2D(prop.x, prop.y, this.currentLayer);
        if (this.currentLayer === 'surface' && Math.abs(propZ - footZ) > 105) continue;
        const res = resolveCircleObstaclePush(p.x, p.y, p.radius, prop.x, prop.y, prop.radius);
        if (res.collided) {
          p.x = res.x;
          p.y = res.y;
        }
      }
    }
    if (this.currentLayer === 'cavern') {
      const cavPush = resolveCavernWallPush(p.x, p.y, p.radius, this.seed, this.caveEntrances);
      if (cavPush.collided) {
        p.x = cavPush.x;
        p.y = cavPush.y;
      }
    }
    if (this.nest && (this.nest.layer ?? 'surface') === this.currentLayer) {
      const nestZ = this.nest.altZ2D ?? this.getGroundHeight2D(this.nest.x, this.nest.y);
      if (Math.abs(nestZ - footZ) < 110) {
        for (const w of this.nest.walls) {
          const res = resolveCircleObstaclePush(p.x, p.y, p.radius, w.x, w.y, w.radius);
          if (res.collided) {
            p.x = res.x;
            p.y = res.y;
          }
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
        this.emitAcousticRipple(p.x, p.y, rad, loud, p.isSprinting ? '#cbd5e1' : '#94a3b8', false, undefined, footZ);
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
    p.isBreathing =
      wantBreath && stageCanUse(this.lifeStage, 'breath') && (p.isBreathing ? p.thermal > 0.5 : canStartBreath);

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

    // Out-of-combat regeneration: after a few seconds without a hit (and while fed),
    // the matriarch knits back together at a share of her health plus a flat rate.
    const regen = stepOutOfCombatRegen({
      hp: p.hp,
      maxHp: p.maxHp,
      hunger: p.hunger,
      sinceHurt: this.elapsedSec - this.lastHurtAt,
      dt,
    });
    if (regen.hp !== p.hp) {
      p.hp = regen.hp;
      if (p.ghostHp < p.hp) p.ghostHp = p.hp;
    }
    this.regenerating = regen.regenerating;
    this.regenPerSec = regen.ratePerSec;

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
      if (stageCanUse(this.lifeStage, 'latch')) {
        this.toggleLatch();
      } else {
        this.tryLayBroodEgg('standard');
      }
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
    if (this.justPressed.has('KeyJ')) {
      this.readNearbyLog();
    }
  }

  private tryPerformLeap(): void {
    const p = this.player;
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    if (!stageCanUse(this.lifeStage, 'leap') || !matStats.leapUnlocked || p.leapCooldown > 0 || p.isLeaping) return;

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
    this.grantAffinityPath('mobility', 1);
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
      if (en.aiState === 'ko' || (en.layer ?? 'surface') !== this.currentLayer) continue;
      if (Math.hypot(en.x - p.x, en.y - p.y) <= LEAP_AOE_RADIUS + en.radius) {
        en.stunTimer = Math.max(en.stunTimer, matStats.leapStunSec);
        const ka = Math.atan2(en.y - p.y, en.x - p.x);
        this.damageEnemy(en, pounceDmg, ka, 280, false, 'pounce');
      }
    }
  }

  private performRoar(): void {
    if (!stageCanUse(this.lifeStage, 'roar')) return;
    const p = this.player;
    if (p.roarCooldown > 0) return;
    p.roarCooldown = ROAR_COOLDOWN;
    this.trauma = Math.min(1, this.trauma + 0.22);
    this.audio.playRoar();

    const inCavern = this.currentLayer === 'cavern';
    const inSky = !inCavern && (p.skyZone ?? 'surface') !== 'surface';
    const rippleRadius = inCavern ? 760 : inSky ? 860 : 560;
    const rippleColor = inCavern ? '#22d3ee' : inSky ? '#7dd3fc' : '#38bdf8';
    this.emitAcousticRipple(p.x, p.y, rippleRadius, 100, rippleColor, true, p.angle, p.altZ2D);

    if (inCavern) {
      this.audio.playEcholocationPing();
      this.echoPulseTimer = 2.0;
      this.echoOriginMeters.set(p.x * WORLD_SCALE, this.getGroundHeightMeters(p.x, p.y) + 1.0, p.y * WORLD_SCALE);
      this.spawnFloatingText(p.x, p.y, 'SONAR ECHO PULSE', '#22d3ee', 1.25, '📡', 'alert');

      for (const en of this.enemies) {
        if (en.aiState === 'ko' || (en.layer ?? 'surface') !== 'cavern') continue;
        if (Math.hypot(en.x - p.x, en.y - p.y) <= 950) {
          en.echoHighlightTimer = 5.5;
        }
      }
      for (const chunk of this.activeCavernChunks) {
        for (const pk of chunk.pickups) {
          if (Math.hypot(pk.x - p.x, pk.y - p.y) <= 950) {
            pk.echoHighlightTimer = 5.5;
          }
        }
        for (const prop of chunk.props) {
          if (
            (prop.kind === 'crystal_cluster' || prop.kind === 'geothermal_vent') &&
            Math.hypot(prop.x - p.x, prop.y - p.y) <= 950
          ) {
            prop.echoHighlightTimer = 5.5;
          }
        }
      }
    } else if (inSky) {
      this.spawnFloatingText(p.x, p.y, 'SKY ROAR!', '#7dd3fc', 1.25, '🔊', 'alert');
    } else {
      this.spawnFloatingText(p.x, p.y, 'ROAR!', '#38bdf8', 1.25, '🔊', 'alert');
    }

    const summonX = p.x + Math.cos(p.angle) * 230;
    const summonY = p.y + Math.sin(p.angle) * 230;
    const summonRange = inSky ? 920 : 680;

    for (const h of this.hatchlings) {
      if (h.variant !== 'drone' || (h.layer ?? 'surface') !== this.currentLayer) continue;
      if (Math.hypot(h.x - p.x, h.y - p.y) <= summonRange) {
        h.soundTargetX = summonX;
        h.soundTargetY = summonY;
        h.soundTargetTimer = 5.5;
      }
    }

    const pAlt = p.altZ2D ?? this.getGroundHeight2D(p.x, p.y);
    for (const en of this.enemies) {
      if (en.aiState === 'ko' || (en.layer ?? 'surface') !== this.currentLayer) continue;
      const enAlt = en.altZ2D ?? this.getGroundHeight2D(en.x, en.y);
      if (Math.abs(enAlt - pAlt) > 160) continue;
      if (isTargetInCone(p.x, p.y, p.angle, 210, 0.72, en.x, en.y, en.radius)) {
        en.stunTimer = Math.max(en.stunTimer, 0.65);
        en.vx += Math.cos(p.angle) * 140;
        en.vy += Math.sin(p.angle) * 140;
      }
    }
    this.emitHud();
  }

  private performMeleeSlash(): void {
    if (!stageCanUse(this.lifeStage, 'slash')) return;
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
    const stageDef = getLifeStageDef(this.lifeStage);
    const form = this.formStats();
    const slashRange = matStats.slashRangeTotal * stageDef.rangeScale * form.range;
    const pAlt = p.altZ2D ?? this.getGroundHeight2D(p.x, p.y);

    this.audio.playSlash();
    if (!matStats.silentMovement) {
      this.emitAcousticRipple(p.x, p.y, 240 * matStats.noiseMultiplier, 68, '#67e8f9', false, undefined, pAlt);
    }

    let hitAny = false;
    let heavyHit = false;

    for (const en of this.enemies) {
      if (en.aiState === 'ko' || (en.layer ?? 'surface') !== this.currentLayer) continue;
      const enAlt = en.altZ2D ?? this.getGroundHeight2D(en.x, en.y);
      if (this.currentLayer === 'surface' && Math.abs(enAlt - pAlt) > 135) continue;
      if (isTargetInCone(p.x, p.y, p.angle, slashRange, SLASH_ARC_RAD * 0.5, en.x, en.y, en.radius)) {
        const dmg = Math.round(
          (32 + matStats.slashDamageBonus) * stageDef.slashDamageScale * form.slash * (1 - en.armor * 0.55)
        );
        this.damageEnemy(en, dmg, p.angle, 300, false, 'claw');
        hitAny = true;
        if (en.hp <= 0) heavyHit = true;
      }
    }

    for (const chunk of this.getActiveLayerChunks()) {
      for (let i = chunk.props.length - 1; i >= 0; i--) {
        const prop = chunk.props[i];
        if (!prop.destructible) continue;
        const propZ = prop.altZ2D ?? this.getLayerGroundHeight2D(prop.x, prop.y, this.currentLayer);
        if (this.currentLayer === 'surface' && Math.abs(propZ - pAlt) > 115) continue;
        if (isTargetInCone(p.x, p.y, p.angle, slashRange, SLASH_ARC_RAD * 0.5, prop.x, prop.y, prop.radius)) {
          const woodDmg = matStats.instantWoodDestruction
            ? prop.hp + 10
            : Math.max(1, Math.round((24 + matStats.slashDamageBonus * 0.5) * stageDef.slashDamageScale));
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
    const surf = this.getGroundHeight2D(p.x, p.y);
    const oz = Math.max(24 + p.elev, (p.altZ2D ?? surf) - surf + 24);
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

    const pAlt = p.altZ2D ?? this.getGroundHeight2D(p.x, p.y);
    const surfAtP = this.getLayerGroundHeight2D(p.x, p.y, this.currentLayer);

    if (Math.random() < 0.35) {
      this.emitAcousticRipple(ox, oy, 220, 52, '#fb923c', false, undefined, pAlt);
    }

    if (this.scorchDecals.length < 40 && Math.random() < Math.max(0.55, matStats.puddleChance)) {
      const dist = 95 + Math.random() * (range * 0.55);
      const a = p.angle + (Math.random() - 0.5) * halfAngle;
      const sx = ox + Math.cos(a) * dist;
      const sy = oy + Math.sin(a) * dist;
      const rad = 26 + Math.random() * 14 + (p.inAcid ? 8 : 0);
      this.scorchDecals.push({
        id: this.nextEntityId++,
        x: sx,
        y: sy,
        radius: rad,
        life: 3.4,
        maxLife: 3.4,
        tickTimer: 0.15,
        kind: p.inAcid ? 'acid' : 'thermal',
        layer: this.currentLayer,
        altZ2D: pAlt,
      });
      if (!p.inAcid && this.currentLayer === 'surface' && pAlt - surfAtP < 90) {
        for (const mesh of this.terrainMeshes.values()) {
          bakeTerrainThermalScorch(mesh, sx, sy, rad * 1.45, 0.72);
        }
      }
    }

    const thermalTickDmg = Math.round(9 * matStats.thermalDamageMultiplier * (p.inAcid ? 1.25 : 1));
    let thermalHits = 0;
    for (const en of this.enemies) {
      if (en.aiState === 'ko' || (en.layer ?? 'surface') !== this.currentLayer) continue;
      const enAlt = en.altZ2D ?? this.getLayerGroundHeight2D(en.x, en.y, this.currentLayer);
      if (this.currentLayer === 'surface' && Math.abs(enAlt - pAlt) > 135) continue;
      if (isTargetInCone(ox, oy, p.angle, range, halfAngle, en.x, en.y, en.radius)) {
        en.armor = Math.max(0, en.armor - 0.12);
        en.burnTimer = 2.6;
        this.damageEnemy(en, thermalTickDmg, p.angle, 65, true, 'thermal');
        thermalHits += 1;
      }
    }

    for (const chunk of this.getActiveLayerChunks()) {
      for (let i = chunk.props.length - 1; i >= 0; i--) {
        const prop = chunk.props[i];
        if (!prop.destructible) continue;
        const propZ = prop.altZ2D ?? this.getLayerGroundHeight2D(prop.x, prop.y, this.currentLayer);
        if (this.currentLayer === 'surface' && Math.abs(propZ - pAlt) > 135) continue;
        if (isTargetInCone(ox, oy, p.angle, range, halfAngle, prop.x, prop.y, prop.radius)) {
          if (prop.kind === 'tree' && !prop.isStump) {
            prop.burningTimer = 5.0;
            if (prop.burnTickTimer === undefined || prop.burnTickTimer <= 0) {
              prop.burnTickTimer = 0.35;
            }
          }
          const woodDmg = matStats.instantWoodDestruction ? prop.hp + 10 : 9;
          this.damageProp(chunk, i, woodDmg, true);
          thermalHits += 1;
        }
      }
    }

    // Burning things is what feeds the thermal lineage; throttled so it is earned, not farmed per tick.
    if (thermalHits > 0) {
      this.thermalAffinityTicks += 1;
      if (this.thermalAffinityTicks >= 3) {
        this.thermalAffinityTicks = 0;
        this.grantAffinityPath('thermal', 1);
      }
    }
  }

  private performAcidSpit(): void {
    if (!stageCanUse(this.lifeStage, 'acid')) {
      this.spawnFloatingText(this.player.x, this.player.y, 'Acid glands mature at Matriarch', '#a78bfa', 0.95);
      return;
    }
    const p = this.player;
    if (p.acidSpitCooldown > 0) return;

    p.acidSpitCooldown = ACID_SPIT_COOLDOWN * this.formPassive('acidCooldownScale', 'mul');
    p.acidSpitTimer = 0.34;
    this.audio.playAcidSpit();
    this.trauma = Math.min(1, this.trauma + 0.14);

    const cosP = Math.cos(p.pitch);
    const sinP = Math.sin(p.pitch);
    const fwdX = Math.cos(p.angle);
    const fwdY = Math.sin(p.angle);
    const mouthX = p.x + fwdX * 26;
    const mouthY = p.y + fwdY * 26;
    const surfAtP = this.getGroundHeight2D(p.x, p.y);
    const playerAltZ = p.altZ2D ?? surfAtP;
    const mouthZ = Math.max(24 + p.elev, playerAltZ - surfAtP + 24);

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
      damage: ACID_SPIT_DIRECT_DAMAGE * this.formPassive('acidDamageScale', 'mul'),
      life: 1.5,
      maxLife: 1.5,
      kind: 'player_acid',
      fromEnemy: false,
      layer: this.currentLayer,
      altZ2D: playerAltZ,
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

    this.emitAcousticRipple(mouthX, mouthY, 210, 48, '#a3e635', false, undefined, playerAltZ);
    this.emitHud();
  }

  private detonateAcidSpit(ax: number, ay: number, directEnemy?: Enemy, impactAltZ?: number): void {
    this.audio.playAcidMelt();
    this.trauma = Math.min(1, this.trauma + 0.24);
    const surfHere = this.getLayerGroundHeight2D(ax, ay, this.currentLayer);
    const effAltZ = impactAltZ ?? this.player.altZ2D ?? surfHere;
    const elevOffset = Math.max(0, effAltZ - surfHere);
    this.emitAcousticRipple(ax, ay, 240, 56, '#84cc16', false, undefined, effAltZ);

    // Bubbling caustic splash particles
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 55 + Math.random() * 165;
      this.spawnParticle({
        x: ax,
        y: ay,
        z: elevOffset + 10,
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
      layer: this.currentLayer,
      altZ2D: effAltZ,
    });

    // Physically crater and tint the 3D terrain / cavern floor mesh vertices (skip when high in the sky)
    const craterRadius = 68;
    const craterDepthM = 0.42;
    if (this.currentLayer === 'cavern') {
      this.cavernAcidCraters.push({ x: ax, y: ay, radius: craterRadius, depthMeters: craterDepthM });
      if (this.cavernAcidCraters.length > 56) {
        this.cavernAcidCraters.shift();
      }
      for (const mesh of this.cavernFloorMeshes.values()) {
        deformTerrainAcidCrater(mesh, ax, ay, craterRadius, craterDepthM);
      }
    } else if (elevOffset < 90) {
      this.acidCraters.push({ x: ax, y: ay, radius: craterRadius, depthMeters: craterDepthM });
      if (this.acidCraters.length > 56) {
        this.acidCraters.shift();
      }
      for (const mesh of this.terrainMeshes.values()) {
        deformTerrainAcidCrater(mesh, ax, ay, craterRadius, craterDepthM);
      }
    }

    // Melt ANY type of enemy within splash or direct impact (ignores armor + strips armor + applies DoT)
    for (const en of this.enemies) {
      if (en.aiState === 'ko' || (en.layer ?? 'surface') !== this.currentLayer) continue;
      const enAlt = en.altZ2D ?? this.getLayerGroundHeight2D(en.x, en.y, this.currentLayer);
      if (this.currentLayer === 'surface' && Math.abs(enAlt - effAltZ) > 135 && directEnemy !== en) continue;
      const isDirect = directEnemy === en;
      const d = Math.hypot(en.x - ax, en.y - ay);
      if (isDirect || d <= ACID_SPIT_SPLASH_RADIUS + en.radius) {
        const acidScale = this.formPassive('acidDamageScale', 'mul');
        const dmg = (isDirect ? ACID_SPIT_DIRECT_DAMAGE : ACID_SPIT_SPLASH_DAMAGE) * acidScale;
        this.meltEnemyWithAcid(en, dmg, Math.atan2(en.y - ay, en.x - ax));
        this.grantAffinityPath('thermal', isDirect ? 2 : 1);
      }
    }

    // Melt world props on active layer
    for (const chunk of this.getActiveLayerChunks()) {
      for (let i = chunk.props.length - 1; i >= 0; i--) {
        const prop = chunk.props[i];
        if (prop.kind === 'acid_pool' || prop.kind === 'geothermal_vent') continue;
        const propZ = prop.altZ2D ?? this.getLayerGroundHeight2D(prop.x, prop.y, this.currentLayer);
        if (this.currentLayer === 'surface' && Math.abs(propZ - effAltZ) > 135) continue;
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

  private meltWorldPropWithAcid(
    chunk: { props: WorldProp[]; pickups: PickupItem[] },
    propIndex: number,
    intensity = 1.0
  ): void {
    const prop = chunk.props[propIndex];
    if (!prop) return;

    prop.hitFlash = 0.12;
    const meltStep =
      (prop.kind === 'boulder' || prop.kind === 'altar' || prop.kind === 'stalagmite' || prop.kind === 'cave_pillar'
        ? 0.52
        : 0.65) * intensity;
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
      const isCrystal = prop.kind === 'crystal_cluster';
      const pts = prop.kind === 'altar' || prop.kind === 'outpost' ? 40 : isCrystal ? 35 : prop.kind === 'boulder' ? 25 : 18;
      const bio = prop.kind === 'altar' || prop.kind === 'outpost' ? 10 : isCrystal ? 12 : prop.kind === 'boulder' ? 6 : 4;
      this.score += pts;
      this.awardBiomass(bio);
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.saveBestScore(this.bestScore);
      }
      this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
      this.spawnFloatingText(prop.x, prop.y, `Melted +${bio} Bio`, '#a3e635', 1.02, '🧪', 'acid');

      if (isCrystal) {
        chunk.pickups.push({
          id: this.nextEntityId++,
          kind: 'crystal_shard',
          x: prop.x,
          y: prop.y,
          radius: 13,
          hungerRestore: 8,
          hpRestore: 6,
          scoreValue: 24,
          biomassValue: 12,
          woodValue: 2,
          bobPhase: Math.random() * Math.PI * 2,
          ttl: 50,
          layer: this.currentLayer,
        });
      } else if (prop.kind !== 'fern' && Math.random() < 0.72) {
        chunk.pickups.push({
          id: this.nextEntityId++,
          kind: prop.kind === 'tree' || prop.kind === 'fungal_cluster' ? 'grub' : 'nutrient',
          x: prop.x,
          y: prop.y,
          radius: 12,
          hungerRestore: 20,
          hpRestore: 10,
          scoreValue: 20,
          biomassValue: 8,
          bobPhase: Math.random() * Math.PI * 2,
          ttl: 40,
          layer: this.currentLayer,
        });
      }
      this.emitHud();
    } else {
      this.spawnFloatingText(prop.x, prop.y, 'Melting...', '#bef264', 0.85, '🧪', 'acid');
    }
  }

  private tryLayBroodEgg(mode: 'standard' | 'drone'): void {
    const p = this.player;
    // The cocoon is immobile, so its clutch is laid straight from the shell.
    if (this.lifeStage === 'cocoon') {
      this.layBroodFromCocoon();
      return;
    }
    if (!stageCanUse(this.lifeStage, 'layEggs')) {
      this.spawnFloatingText(p.x, p.y, 'A brood needs a Matriarch', '#a78bfa', 0.95);
      return;
    }
    if (p.eggLayTimer > 0) return;
    const cost = mode === 'drone' ? DRONE_EGG_HUNGER_COST : EGG_HUNGER_COST;
    if (!canLayBroodEgg(p.hunger, this.eggs.length, this.hatchlings.length, p.eggCooldown, this.broodCap(), cost)) {
      if (p.hunger < cost + 4) {
        this.spawnFloatingText(p.x, p.y, 'Need Hunger', '#fbbf24', 0.9);
      } else if (this.eggs.length + this.hatchlings.length >= this.broodCap()) {
        this.spawnFloatingText(p.x, p.y, 'Swarm at capacity', '#a78bfa', 0.9);
      }
      return;
    }

    const dualSac = this.appearance.abdomen.birthingSacEnabled;
    const cycleDuration = dualSac ? SAC_BIRTH_DURATION : EGG_LAY_DURATION;

    // Begin 15-second Sac 1 -> Canal -> Sac 2 -> Live Newborn Egg cycle (or 1.2s single-sac drop)
    p.hunger = clamp(p.hunger - cost, 0, p.maxHunger);
    p.eggCooldown = cycleDuration + 0.45;
    p.eggLayDuration = cycleDuration;
    p.eggLayTimer = cycleDuration;
    p.eggLayMode = mode;
    p.eggLaySpawned = false;
    if (dualSac) {
      p.sacTransferStage = 'transferring';
      p.sacTransferProgress = 0;
      p.sacTransferMode = mode;
      this.spawnFloatingText(
        p.x,
        p.y,
        mode === 'drone' ? 'Canal → Sac 2 (15s Drone)' : 'Canal → Sac 2 (15s)',
        '#67e8f9',
        1.0
      );
    } else {
      p.sacTransferStage = 'idle';
      p.sacTransferProgress = 0;
      p.sacTransferMode = null;
    }
    this.audio.playEggBrace();
    this.grantAffinityPath('brood', 3);
    this.emitHud();
  }

  private getRearEggSocketWorld2D(): { x: number; y: number } {
    const p = this.player;
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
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
    return {
      x: Number.isFinite(socketX) && fwdDot < -4 ? socketX : fallbackRear.x,
      y: Number.isFinite(socketY) && fwdDot < -4 ? socketY : fallbackRear.y,
    };
  }

  private spawnEggFromRearAbdomen(mode: 'standard' | 'drone', fromBirthingSac = false): void {
    const p = this.player;
    const broodStats = computeBroodStats(this.evolution);
    const { x: baseEx, y: baseEy } = this.getRearEggSocketWorld2D();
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
        hatchTime: fromBirthingSac ? Math.min(broodStats.eggHatchTime, 2.8) : broodStats.eggHatchTime,
        pulsePhase: Math.random() * Math.PI * 2,
        variant,
        layer: this.currentLayer,
        altZ2D: p.altZ2D,
        fromBirthingSac,
      });

      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 44 + Math.random() * 68;
        this.spawnParticle({
          x: ex,
          y: ey,
          z: 8 + (p.altZ2D ? Math.max(0, p.altZ2D - this.getGroundHeight2D(ex, ey)) : 0),
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          vz: 42,
          size: 4.0,
          color: variant === 'drone' ? '#cffafe' : '#67e8f9',
          alpha: 0.94,
          maxLife: 0.48,
          gravity: 105,
          kind: 'circle',
        });
      }
    }

    if (fromBirthingSac) {
      this.spawnFloatingText(
        baseEx,
        baseEy,
        mode === 'drone' ? 'Live Drone Egg Dropped!' : 'Live Newborn Egg Dropped!',
        mode === 'drone' ? '#cffafe' : '#67e8f9',
        0.95
      );
    }

    this.recentEggLayTimer = 6.0;
    this.audio.playEggLay();
    this.emitHud();
  }

  private birthHatchlingFromSocket(
    ex: number,
    ey: number,
    variant: Hatchling['variant'],
    label: string,
    layer: WorldLayer,
    altZ2D?: number
  ): void {
    const broodStats = computeBroodStats(this.evolution);
    this.hatchlingsHatched += 1;
    this.advanceQuest('hatchlingsHatched', 1);
    this.grantAffinityPath('brood', 2);
    this.hatchlings.push({
      id: this.nextEntityId++,
      x: ex,
      y: ey,
      vx: Math.cos(this.player.bodyAngle + Math.PI) * 32,
      vy: Math.sin(this.player.bodyAngle + Math.PI) * 32,
      angle: this.player.bodyAngle,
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
      layer,
      altZ2D,
    });

    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 48 + Math.random() * 72;
      this.spawnParticle({
        x: ex,
        y: ey,
        z: 10 + (altZ2D ? Math.max(0, altZ2D - this.getGroundHeight2D(ex, ey)) : 0),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 48,
        size: 4.2,
        color: variant === 'drone' ? '#cffafe' : '#67e8f9',
        alpha: 0.95,
        maxLife: 0.52,
        gravity: 95,
        kind: 'circle',
      });
    }

    if (layer === this.currentLayer) {
      this.spawnFloatingText(
        ex,
        ey,
        label,
        variant === 'drone' ? '#cffafe' : '#67e8f9',
        1.0
      );
    }
  }

  private updateEggsAndHatchlings(dt: number): void {
    const broodStats = computeBroodStats(this.evolution);
    const n = this.nest;
    const dualSacActive = this.appearance.abdomen.birthingSacEnabled;
    let absorbedSocketPos: { x: number; y: number } | null = null;

    for (let i = this.eggs.length - 1; i >= 0; i--) {
      const egg = this.eggs[i];
      const eggLayer = egg.layer ?? 'surface';
      const inNest =
        n && (n.layer ?? 'surface') === eggLayer ? Math.hypot(egg.x - n.x, egg.y - n.y) <= n.radius : false;
      const hatchMult =
        inNest && n
          ? n.sheltered && egg.variant === 'drone'
            ? Math.max(n.hatchMultiplier, 2.4)
            : n.hatchMultiplier
          : 1.0;
      egg.age += dt * hatchMult;

      // Transfer already-hatching nearby ground eggs directly into Secondary Birthing Sac (Sac 2) to give birth
      if (
        dualSacActive &&
        !egg.fromBirthingSac &&
        this.player.eggLayTimer <= 0 &&
        eggLayer === this.currentLayer &&
        egg.age / Math.max(0.01, egg.hatchTime) >= 0.35 &&
        Math.hypot(egg.x - this.player.x, egg.y - this.player.y) <= 85
      ) {
        if (!absorbedSocketPos) {
          absorbedSocketPos = this.getRearEggSocketWorld2D();
        }
        const sx = absorbedSocketPos.x;
        const sy = absorbedSocketPos.y;
        for (let t = 0; t < 8; t++) {
          const frac = t / 7;
          const px = lerp(egg.x, sx, frac);
          const py = lerp(egg.y, sy, frac);
          this.spawnParticle({
            x: px,
            y: py,
            z: 10 + frac * 6,
            vx: (sx - egg.x) * 1.4,
            vy: (sy - egg.y) * 1.4,
            vz: 24,
            size: 3.6,
            color: egg.variant === 'drone' ? '#cffafe' : '#67e8f9',
            alpha: 0.9,
            maxLife: 0.38,
            gravity: 50,
            kind: 'circle',
          });
        }
        this.eggs.splice(i, 1);
        const variant: Hatchling['variant'] = egg.variant ?? 'skirmisher';
        this.birthHatchlingFromSocket(
          sx,
          sy,
          variant,
          variant === 'drone' ? 'Sac 2 · Drone Born!' : 'Sac 2 · Brood Born!',
          eggLayer,
          this.player.altZ2D ?? egg.altZ2D
        );
        this.recentEggLayTimer = Math.max(this.recentEggLayTimer, 4.5);
        this.sacBirthFlashTimer = 0.55;
        this.sacBirthFlashMode = variant === 'drone' ? 'drone' : 'standard';
        this.audio.playHatch();
        this.emitHud();
        continue;
      }

      if (egg.age >= egg.hatchTime) {
        this.eggs.splice(i, 1);
        this.hatchlingsHatched += 1;
        this.advanceQuest('hatchlingsHatched', 1);
        this.grantAffinityPath('brood', 2);
        const variant: Hatchling['variant'] = egg.variant ?? 'skirmisher';

        // Hand off existing 3D egg mesh into post-hatch shell-burst animation
        const existingEggHandle = this.eggMeshes.get(egg.id);
        if (existingEggHandle) {
          this.eggMeshes.delete(egg.id);
          this.hatchedEggBursts.push({
            id: egg.id,
            x: egg.x,
            y: egg.y,
            altZ2D: egg.altZ2D,
            layer: eggLayer,
            pulsePhase: egg.pulsePhase,
            timer: 0.95,
            maxTimer: 0.95,
            handle: existingEggHandle,
          });
        }

        // Hatching shell-crack & bioluminescent fluid splash particles
        for (let sp = 0; sp < 14; sp++) {
          const a = Math.random() * Math.PI * 2;
          const spd = 46 + Math.random() * 82;
          this.spawnParticle({
            x: egg.x,
            y: egg.y,
            z: 10 + (egg.altZ2D ? Math.max(0, egg.altZ2D - this.getGroundHeight2D(egg.x, egg.y)) : 0),
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            vz: 48 + Math.random() * 32,
            size: 3.8 + Math.random() * 1.8,
            color: variant === 'drone' ? '#cffafe' : variant === 'spitter' ? '#bef264' : '#67e8f9',
            alpha: 0.95,
            maxLife: 0.54,
            gravity: 115,
            kind: 'circle',
          });
        }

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
          layer: eggLayer,
          altZ2D: egg.altZ2D,
        });
        this.audio.playHatch();
        if (eggLayer === this.currentLayer) {
          this.spawnFloatingText(
            egg.x,
            egg.y,
            variant === 'drone' ? 'Flying Drone Hatched!' : variant === 'spitter' ? 'Spitter Hatched!' : 'Hatched!',
            variant === 'drone' ? '#cffafe' : '#67e8f9',
            1.0
          );
        }
        this.emitHud();
      }
    }

    for (let b = this.hatchedEggBursts.length - 1; b >= 0; b--) {
      const burst = this.hatchedEggBursts[b];
      burst.timer -= dt;
      if (burst.timer <= 0) {
        this.scene.remove(burst.handle.root);
        burst.handle.dispose();
        this.hatchedEggBursts.splice(b, 1);
      }
    }

    for (let i = this.hatchlings.length - 1; i >= 0; i--) {
      const h = this.hatchlings[i];
      const hLayer = h.layer ?? 'surface';
      h.life -= dt;
      h.attackCooldown = Math.max(0, h.attackCooldown - dt);
      h.spitCooldown = Math.max(0, h.spitCooldown - dt);
      h.hitFlash = Math.max(0, h.hitFlash - dt);
      h.soundTargetTimer = Math.max(0, h.soundTargetTimer - dt);

      if (n && (n.layer ?? 'surface') === hLayer && Math.hypot(h.x - n.x, h.y - n.y) <= n.radius) {
        h.hp = clamp(h.hp + 8 * dt, 0, h.maxHp);
      }

      if (h.variant === 'drone' && !h.matured) {
        h.matureAge += dt;
        if (h.matureAge >= 4.0) {
          h.matured = true;
          h.maxHp = Math.round(h.maxHp * 1.25);
          h.hp = h.maxHp;
          if (hLayer === this.currentLayer) {
            this.spawnFloatingText(h.x, h.y, 'Flying Drone Matured!', '#a5f3fc', 0.95);
          }
        }
      }

      if (h.hp <= 0 || h.life <= 0) {
        this.hatchlings.splice(i, 1);
        this.emitHud();
        continue;
      }

      if (hLayer !== this.currentLayer) {
        if (h.variant === 'drone') {
          h.wingPhase = (h.wingPhase ?? 0) + dt * 12;
        }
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
            if (en.aiState === 'ko' || (en.layer ?? 'surface') !== hLayer) continue;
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
          if (en.aiState === 'ko' || (en.layer ?? 'surface') !== hLayer) continue;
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
          layer: hLayer,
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
        // Drones fly above ground obstacles, climb effortlessly to sky ledges, & swoop down to strike enemies
        const targetAlt = targetEnemy
          ? (targetEnemy.altZ2D ?? this.getGroundHeight2D(targetEnemy.x, targetEnemy.y))
          : (this.player.altZ2D ?? this.getGroundHeight2D(this.player.x, this.player.y));
        const diveElev = targetEnemy && d < 95 ? 20 : h.matured ? 54 : 38;
        const hoverBob = Math.sin(this.time * 3.2 + h.id) * 6;
        const goalAltZ = targetAlt + diveElev + hoverBob;
        const curAlt = h.altZ2D ?? this.getGroundHeight2D(h.x, h.y) + (h.elev ?? 42);
        const nextAlt = lerp(curAlt, goalAltZ, Math.min(1, dt * 6));
        h.altZ2D = nextAlt;
        h.elev = Math.max(8, nextAlt - this.getGroundHeight2D(h.x, h.y));
        h.wingPhase = (h.wingPhase ?? 0) + dt * (targetEnemy ? 24 : 16);
        const turnDelta = normalizeAngle(h.angle - prevAngle);
        h.flightRoll = lerp(h.flightRoll ?? 0, clamp(-turnDelta * 6.5, -0.55, 0.55), Math.min(1, dt * 10));
      } else {
        h.altZ2D =
          hLayer === 'surface'
            ? this.getEffectiveSurfaceSupport2D(h.x, h.y, h.altZ2D ?? this.getGroundHeight2D(h.x, h.y))
            : this.getGroundHeight2D(h.x, h.y);
        if (n && (n.layer ?? 'surface') === hLayer) {
          for (const w of n.walls) {
            const res = resolveCircleObstaclePush(h.x, h.y, h.radius, w.x, w.y, w.radius);
            if (res.collided) {
              h.x = res.x;
              h.y = res.y;
            }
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

  private damageProp(
    chunk: { props: WorldProp[]; pickups: PickupItem[] },
    propIndex: number,
    dmg: number,
    fromThermal = false
  ): void {
    const prop = chunk.props[propIndex];
    if (!prop.destructible || prop.isStump) return;

    prop.hp -= dmg;
    prop.hitFlash = 0.09;

    if (prop.kind === 'crystal_cluster') {
      if (!fromThermal) this.audio.playSplinter();
      this.emitAcousticRipple(prop.x, prop.y, 300, 74, '#22d3ee');
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 65 + Math.random() * 110;
        this.spawnParticle({
          x: prop.x,
          y: prop.y,
          z: 16,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          vz: 65 + Math.random() * 55,
          size: 4 + Math.random() * 2.5,
          color: i % 2 === 0 ? '#22d3ee' : '#a5f3fc',
          alpha: 0.95,
          maxLife: 0.48,
          gravity: 220,
          kind: 'spark',
        });
      }
      if (prop.hp <= 0) {
        chunk.props.splice(propIndex, 1);
        this.score += 35;
        this.awardBiomass(12);
        this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
        this.spawnFloatingText(prop.x, prop.y, '+35 · Crystal Shards', '#67e8f9', 1.05, '💎');
        const shardCount = 1 + (Math.random() < 0.5 ? 1 : 0);
        for (let s = 0; s < shardCount; s++) {
          const sa = Math.random() * Math.PI * 2;
          chunk.pickups.push({
            id: this.nextEntityId++,
            kind: 'crystal_shard',
            x: prop.x + Math.cos(sa) * (10 + s * 14),
            y: prop.y + Math.sin(sa) * (10 + s * 14),
            radius: 13,
            hungerRestore: 8,
            hpRestore: 6,
            scoreValue: 24,
            biomassValue: 12,
            woodValue: 2,
            bobPhase: Math.random() * Math.PI * 2,
            ttl: -1,
            layer: this.currentLayer,
          });
        }
        this.emitHud();
      }
      return;
    }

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
        this.awardBiomass(4);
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
      this.awardBiomass(bio);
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
    if (this.isCampHuman(en)) {
      en.humanChatTimer = Math.min(en.humanChatTimer ?? 0, 0.1);
      if (en.kind === 'adventurer' && !en.humanDiscovered) this.humanDiscoversCreature(en);
    }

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
      en.koDuration = en.kind === 'ultra' ? 1.0 : en.kind === 'boss' ? 0.75 : 0.36;
      en.koTimer = en.koDuration;
      this.kills += 1;
      this.advanceQuest('kills', 1);
      if (this.isEliteKind(en.kind)) this.advanceQuest('eliteKills', 1);
      if (en.kind === 'boss') {
        this.advanceQuest('bossKills', 1);
        this.primeKilledAt = this.elapsedSec;
      }
      this.alertLevel = clamp(this.alertLevel + (en.kind === 'hunter' ? 14 : 6), 0, 100);
      this.bestiary = recordFaunaKill(this.bestiary, en.kind, this.elapsedSec);
      this.saveBestiary(this.bestiary);
      this.callbacks.onBestiaryChange?.(this.bestiary);
      const pts =
        en.kind === 'camper'
          ? 70
          : en.kind === 'vlogger'
            ? 110
            : en.kind === 'adventurer'
              ? 150
              : en.kind === 'ultra'
                ? 1500
          : en.kind === 'boss'
            ? 400
            : en.kind === 'hunter'
            ? 140
            : en.kind === 'brute'
              ? 120
              : en.kind === 'crystal_beetle'
                ? 110
                : en.kind === 'crag_raptor'
                  ? 95
                  : en.kind === 'sky_skimmer'
                    ? 80
                    : en.kind === 'spitter'
                      ? 75
                      : en.kind === 'cave_stalker'
                        ? 70
                        : en.kind === 'researcher'
                          ? 90
                          : en.kind === 'dodo'
                            ? 60
                            : 50;
      const killBio =
        en.kind === 'camper'
          ? 16
          : en.kind === 'vlogger'
            ? 22
            : en.kind === 'adventurer'
              ? 26
              : en.kind === 'ultra'
                ? 120
          : en.kind === 'boss'
            ? 35
            : en.kind === 'hunter' || en.kind === 'crystal_beetle'
            ? 14
            : en.kind === 'crag_raptor'
              ? 12
              : en.kind === 'brute' || en.kind === 'sky_skimmer'
                ? 10
                : en.kind === 'cave_stalker'
                  ? 8
                  : en.kind === 'researcher'
                    ? 20
                    : en.kind === 'dodo'
                      ? 16
                      : en.kind === 'spitter'
                        ? 6
                        : 4;
      this.score += pts;
      this.awardBiomass(killBio);
      this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.saveBestScore(this.bestScore);
      }
      this.spawnFloatingText(en.x, en.y, `+${pts} · +${killBio} Bio`, '#34d399', 1.15, undefined, undefined, en.radius * 2.4);
      if (en.kind === 'dodo') {
        this.audio.playResidentGulp();
        this.spawnFloatingText(en.x, en.y, '…dodo.', '#fbbf24', 0.95, undefined, undefined, en.radius * 3.4);
      } else if (en.kind === 'researcher') {
        // A really loud dying scream in the survivor's own voice, then the gulp.
        const slot = researcherSlot(en.id);
        const pan = computeVoicePan(this.player.angle, en.x - this.player.x, en.y - this.player.y);
        const deathClip = researcherDeathClip(Math.floor(Math.random() * RESEARCHER_DEATH_LINES.length), slot);
        this.audio.playVoiceClip(deathClip.id, {
          pan,
          distance: 0.05,
          gain: 2.2,
          fallback: {
            pitch: RESEARCHER_VOICES[slot]?.fallbackPitch ?? 138,
            pan,
            distance: 0.05,
            mode: 'shout',
            syllables: 2,
          },
        });
        this.audio.playResidentGulp();
        this.spawnFloatingText(
          en.x,
          en.y,
          '…I was in the east wing…',
          '#e2e8f0',
          0.9,
          undefined,
          undefined,
          en.radius * 3.4
        );
      } else if (this.isCampHuman(en)) {
        // Eating a camp human: the last line in their own voice, a gulp, and a short epitaph.
        const humanPack = humanVoicePack(en.kind);
        const pan = computeVoicePan(this.player.angle, en.x - this.player.x, en.y - this.player.y);
        if (humanPack) {
          const line = humanClip(humanPack, 'caught', Math.floor(Math.random() * humanPack.caught.length));
          this.audio.playVoiceClip(line.id, {
            pan,
            distance: 0.05,
            gain: 1.3,
            fallback: { pitch: humanPack.fallbackPitch, pan, distance: 0.05, mode: 'shout', syllables: 2 },
          });
          this.spawnFloatingText(en.x, en.y, line.text, '#fde68a', 0.94, undefined, undefined, en.radius * 3.8);
        }
        this.audio.playResidentGulp();
        const epitaph =
          en.kind === 'camper'
            ? '…should’ve stayed in the tent.'
            : en.kind === 'vlogger'
              ? '…and that’s the clip.'
              : '…not on any animal show.';
        this.spawnFloatingText(en.x, en.y, epitaph, '#fde68a', 0.95, undefined, undefined, en.radius * 3.2);
      } else if (en.kind === 'ultra') {
        // The Ultra's fall: a quake, a banner and the run's biggest bounty.
        this.trauma = Math.min(1, this.trauma + 0.7);
        this.audio.playPounceLand();
        this.spawnFloatingText(en.x, en.y, 'ULTRA SLAIN', '#f43f5e', 1.55, '💀', 'alert');
      }

      const enLayer = en.layer ?? 'surface';
      const pcx = Math.floor(en.x / CHUNK_SIZE);
      const pcy = Math.floor(en.y / CHUNK_SIZE);
      const ch =
        (enLayer === 'cavern'
          ? this.cavernChunks.get(`${pcx},${pcy}`) || this.activeCavernChunks[0]
          : this.chunks.get(`${pcx},${pcy}`) || this.activeChunks[0]);
      if (ch) {
        if (en.kind === 'boss' || en.kind === 'ultra') {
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
            layer: enLayer,
            altZ2D: en.altZ2D,
          });
          if (en.kind === 'ultra') {
            ch.pickups.push({
              id: this.nextEntityId++,
              kind: 'apex_core',
              x: en.x + 46,
              y: en.y + 24,
              radius: 17,
              hungerRestore: 45,
              hpRestore: 35,
              scoreValue: 150,
              biomassValue: 75,
              bobPhase: 1.7,
              ttl: 60,
              layer: enLayer,
              altZ2D: en.altZ2D,
            });
          }
        } else if (en.kind === 'crystal_beetle') {
          ch.pickups.push({
            id: this.nextEntityId++,
            kind: 'crystal_shard',
            x: en.x,
            y: en.y,
            radius: 13,
            hungerRestore: 10,
            hpRestore: 8,
            scoreValue: 26,
            biomassValue: 14,
            woodValue: 2,
            bobPhase: Math.random() * Math.PI * 2,
            ttl: 45,
            layer: enLayer,
            altZ2D: en.altZ2D,
          });
        } else if (en.kind === 'crag_raptor' || en.kind === 'sky_skimmer') {
          ch.pickups.push({
            id: this.nextEntityId++,
            kind: en.kind === 'crag_raptor' ? 'nesting_pod' : 'sky_berry',
            x: en.x,
            y: en.y,
            radius: 13,
            hungerRestore: en.kind === 'crag_raptor' ? 30 : 24,
            hpRestore: en.kind === 'crag_raptor' ? 16 : 12,
            scoreValue: 28,
            biomassValue: en.kind === 'crag_raptor' ? 14 : 10,
            bobPhase: Math.random() * Math.PI * 2,
            ttl: 40,
            layer: enLayer,
            altZ2D: en.altZ2D,
          });
        } else {
          ch.pickups.push({
            id: this.nextEntityId++,
            kind: en.kind === 'cave_stalker' ? 'grub' : 'nutrient',
            x: en.x,
            y: en.y,
            radius: 13,
            hungerRestore: en.kind === 'brute' ? 32 : 22,
            hpRestore: en.kind === 'brute' ? 16 : 10,
            scoreValue: 25,
            biomassValue: en.kind === 'brute' || en.kind === 'hunter' ? 18 : 10,
            bobPhase: Math.random() * Math.PI * 2,
            ttl: 30,
            layer: enLayer,
            altZ2D: en.altZ2D,
          });
        }
      }
      this.emitHud();
    }
  }

  /* --------------------------- Jungle campsite ----------------------------- */

  private isCampHuman(en: Enemy): boolean {
    return isCampHumanKind(en.kind);
  }

  /** True when the matriarch is out in the open and not still an egg — the campers' "weird creature". */
  private playerIsWeirdSighting(): boolean {
    if (this.currentLayer !== 'surface') return false;
    if (this.lifeStage === 'egg') return false;
    if (this.nest?.playerInside && this.nest.sheltered) return false;
    return true;
  }

  /** Calm wandering around a home point (campers, vloggers, hunters between beats). */
  private humanPatrol(en: Enemy, dt: number, speed: number, homeRadius: number): void {
    en.stateTimer -= dt;
    const dx = en.patrolTargetX - en.x;
    const dy = en.patrolTargetY - en.y;
    const d = Math.hypot(dx, dy);
    if (d < 18 || en.stateTimer <= 0) {
      en.stateTimer = 1.6 + Math.random() * 2.4;
      const wa = Math.random() * Math.PI * 2;
      const wd = 22 + Math.random() * homeRadius;
      en.patrolTargetX = en.homeX + Math.cos(wa) * wd;
      en.patrolTargetY = en.homeY + Math.sin(wa) * wd;
      en.vx *= 0.5;
      en.vy *= 0.5;
    } else {
      const a = Math.atan2(dy, dx);
      en.angle = lerpAngle(en.angle, a, Math.min(1, dt * 4));
      en.vx = lerp(en.vx, Math.cos(a) * speed, Math.min(1, dt * 5));
      en.vy = lerp(en.vy, Math.sin(a) * speed, Math.min(1, dt * 5));
    }
    if (Math.hypot(en.x - en.homeX, en.y - en.homeY) > homeRadius + 120) {
      en.patrolTargetX = en.homeX;
      en.patrolTargetY = en.homeY;
    }
  }

  /** Speak one of a camp human's lines in their own TTS voice, panned & muffled by distance, with a caption. */
  private playHumanLine(en: Enemy, group: HumanVoiceGroup, opts: { gain?: number; color?: string } = {}): void {
    // One camp voice at a time: the shared cooldown keeps three people from talking over each other.
    if (this.campHumanVoiceCooldown > 0) return;
    const pack = humanVoicePack(en.kind);
    if (!pack) return;
    const lines = pack[group];
    if (!lines || lines.length === 0) return;
    const line = humanClip(pack, group, Math.floor(Math.random() * lines.length));
    const p = this.player;
    const dx = en.x - p.x;
    const dy = en.y - p.y;
    const dist = Math.hypot(dx, dy);
    const pan = computeVoicePan(p.angle, dx, dy);
    const distance = computeVoiceDistance(dist);
    this.audio.playVoiceClip(line.id, {
      pan,
      distance,
      gain: opts.gain ?? 1.06,
      fallback: { pitch: pack.fallbackPitch, pan, distance, mode: group === 'idle' ? 'speak' : 'shout', syllables: 3 },
    });
    const color = opts.color ?? (en.kind === 'vlogger' ? '#f9a8d4' : en.kind === 'adventurer' ? '#fdba74' : '#fde68a');
    const icon = group === 'idle' ? undefined : en.kind === 'vlogger' ? '📱' : en.kind === 'adventurer' ? '🎯' : '❗';
    // Stagger caption heights a little so two people talking at once stay readable.
    const captionElev = en.radius * 3.8 + ((en.id * 37) % 34);
    this.spawnFloatingText(en.x, en.y, line.text, color, 0.9, icon, undefined, captionElev);
    this.campHumanVoiceCooldown = Math.max(this.campHumanVoiceCooldown, group === 'idle' ? 2.4 : 1.8);
  }

  /**
   * Spawns the Jungle Campsite humans the first time the matriarch comes near the camp:
   * two campers by the fire, two livestreamers (one on the tripod, one on the cooler)
   * and two adventure hunters on the camp's edge, already watching the treeline.
   */
  private updateCampSpawn(): void {
    if (this.campSpawned) return;
    if (this.currentLayer !== 'surface') return;
    const camp = getCampLocation(this.seed);
    if (Math.hypot(this.player.x - camp.x, this.player.y - camp.y) > CAMP_SPAWN_RADIUS) return;
    this.campSpawned = true;
    this.audio.preloadVoiceClips(allHumanClipIds());
    for (const spawn of CAMP_HUMAN_SPAWNS) {
      this.spawnEnemyAtRing(0, spawn.kind, camp.x + spawn.ox, camp.y + spawn.oy);
    }
    for (const en of this.enemies) {
      if (!this.isCampHuman(en)) continue;
      en.homeX = en.x;
      en.homeY = en.y;
      en.patrolTargetX = en.x;
      en.patrolTargetY = en.y;
      en.humanChatTimer = 1.2 + Math.random() * 3.2;
      en.humanShotTimer = 0;
      en.humanStateTimer = 0;
      en.humanRecording = false;
      en.humanDiscovered = false;
      en.humanMode = en.kind === 'adventurer' ? 'hunt' : 'calm';
      en.aiState = en.kind === 'adventurer' ? 'hunt' : 'patrol';
      en.aggroState = 'patrol';
    }
    this.spawnFloatingText(this.player.x, this.player.y, 'A campfire in the trees…', '#fbbf24', 1.05, '🏕️', 'alert');
  }

  /** Per-frame camp bookkeeping: the live cameras and the livestream state machine. */
  private updateCampSystem(dt: number): void {
    this.campHumanVoiceCooldown = Math.max(0, this.campHumanVoiceCooldown - dt);
    let cameras = 0;
    for (const en of this.enemies) {
      if (en.kind === 'vlogger' && en.aiState !== 'ko' && en.humanRecording) cameras += 1;
    }
    this.updateLiveStream(dt, cameras);
  }

  /** The livestream: viewers, chat, viral milestones and alert; ends when the cameras die or lose the matriarch. */
  private updateLiveStream(dt: number, cameras: number): void {
    const p = this.player;
    const anyVloggerAlive = this.enemies.some((e) => e.kind === 'vlogger' && e.aiState !== 'ko');
    let s = this.liveStreamState;
    // The camera crew is gone: the feed dies straight away.
    if (s && s.status !== 'ended' && !anyVloggerAlive) {
      this.endLiveStream('eaten');
      s = this.liveStreamState;
    }
    if (!s) {
      if (cameras === 0) return;
      this.campStreamsRun += 1;
      const title = LIVESTREAM_TITLES[Math.floor(Math.random() * LIVESTREAM_TITLES.length)];
      const start = Math.max(140, LIVESTREAM_START_VIEWERS - (this.campStreamsRun - 1) * 50);
      this.liveStreamState = {
        status: 'live',
        viewers: start,
        peak: start,
        title,
        chat: ['you are live!', 'first'],
        chatTimer: 0.55,
        lostTimer: 0,
        endedTimer: 0,
        milestone: 0,
        cameras,
        clipOut: false,
        endedReason: null,
      };
      this.audio.playStreamStart();
      this.audio.playCameraBeep();
      this.spawnFloatingText(p.x, p.y, 'LIVE · JUNGLE CAM', '#f472b6', 1.08, '🔴', 'alert');
      return;
    }
    if (s.status === 'ended') {
      s.endedTimer -= dt;
      if (s.endedTimer <= 0) this.liveStreamState = null;
      return;
    }
    s.cameras = cameras;
    if (cameras === 0) {
      if (s.status === 'live') {
        s.status = 'lost';
        s.lostTimer = LIVESTREAM_LOST_GRACE;
        s.chatTimer = 0;
        this.spawnFloatingText(p.x, p.y, 'SIGNAL LOST', '#fda4af', 1.0, '📴', 'alert');
      }
      s.lostTimer -= dt;
      s.viewers = Math.max(45, s.viewers - dt * 24);
      if (s.lostTimer <= 0) this.endLiveStream('signal');
      return;
    }
    if (s.status === 'lost') s.status = 'live';

    // The audience grows every second per camera in frame, plus a share of itself.
    s.viewers += dt * cameras * (LIVESTREAM_VIEWERS_PER_CAMERA + s.viewers * LIVESTREAM_VIEWER_GROWTH);
    s.peak = Math.max(s.peak, s.viewers);
    this.alertLevel = clamp(this.alertLevel + dt * cameras * LIVESTREAM_ALERT_PER_CAMERA_SEC, 0, 100);

    // Chat ticks; chat reacts harder once the clip is big.
    s.chatTimer -= dt;
    if (s.chatTimer <= 0) {
      s.chatTimer = 0.75 + Math.random() * 0.7;
      const pool = s.viewers >= 4000 ? LIVESTREAM_CHAT.concat(LIVESTREAM_CHAT_VIRAL) : LIVESTREAM_CHAT;
      let line = pool[Math.floor(Math.random() * pool.length)];
      if (s.chat[s.chat.length - 1] === line) line = pool[(pool.indexOf(line) + 1) % pool.length];
      s.chat.push(line);
      if (s.chat.length > 8) s.chat.shift();
      this.audio.playStreamChat();
      if (this.campHumanVoiceCooldown <= 0 && Math.random() < 0.34) {
        const v = this.enemies.find((e) => e.kind === 'vlogger' && e.aiState !== 'ko' && e.humanRecording);
        if (v) this.playHumanLine(v, 'hype', { gain: 1.08 });
      }
    }

    // Viewer milestones: 1K "chat is losing it", 5K "clip goes viral", 15K "the Expedition is watching".
    while (s.milestone < LIVESTREAM_VIEWER_MILESTONES.length && s.viewers >= LIVESTREAM_VIEWER_MILESTONES[s.milestone]) {
      const idx = s.milestone;
      s.milestone += 1;
      const reached = LIVESTREAM_VIEWER_MILESTONES[idx];
      this.alertLevel = clamp(this.alertLevel + LIVESTREAM_MILESTONE_ALERT[idx], 0, 100);
      const label = reached >= 15000 ? 'THE EXPEDITION IS WATCHING' : reached >= 5000 ? 'CLIP GOES VIRAL' : 'CHAT IS LOSING IT';
      this.spawnFloatingText(p.x, p.y, `${label} · ${formatViewerCount(reached)} WATCHING`, '#f472b6', 1.14, '🔴', 'alert');
      this.audio.playCameraBeep();
      const v = this.enemies.find((e) => e.kind === 'vlogger' && e.aiState !== 'ko' && e.humanRecording);
      if (v) this.playHumanLine(v, 'hype', { gain: 1.14 });
      if (reached >= 15000) {
        // The Expedition is watching: call the recovery squad in immediately once the player is exposed.
        this.hunterSquadCooldown = 0;
        this.alertLevel = Math.max(this.alertLevel, 75);
      }
    }

    // A little "● REC" floats over the camera operator.
    this.campRecTimer = Math.max(0, this.campRecTimer - dt);
    if (this.campRecTimer <= 0) {
      this.campRecTimer = 1.4;
      const v = this.enemies.find((e) => e.kind === 'vlogger' && e.aiState !== 'ko' && e.humanRecording);
      if (v) this.spawnFloatingText(v.x, v.y, '● REC', '#fca5a5', 0.82, undefined, undefined, v.radius * 3.8);
    }
  }

  private endLiveStream(reason: 'eaten' | 'signal'): void {
    const s = this.liveStreamState;
    if (!s || s.status === 'ended') return;
    s.status = 'ended';
    s.endedReason = reason;
    s.cameras = 0;
    s.endedTimer = LIVESTREAM_ENDED_LINGER;
    s.chat.push(reason === 'signal' ? '…signal lost?' : 'no signal…');
    if (s.chat.length > 8) s.chat = s.chat.slice(-8);
    this.audio.playStreamEnd();
    const p = this.player;
    if (s.peak >= LIVESTREAM_CLIP_OUT_VIEWERS) {
      s.clipOut = true;
      this.alertLevel = clamp(this.alertLevel + LIVESTREAM_CLIP_OUT_ALERT, 0, 100);
      this.spawnFloatingText(p.x, p.y, 'THE CLIP IS ALREADY OUT', '#f472b6', 1.12, '📱', 'alert');
    } else {
      this.spawnFloatingText(
        p.x,
        p.y,
        reason === 'signal' ? 'SIGNAL LOST — NO ONE SAW IT' : 'FEED CUT — NO ONE SAW IT',
        '#fda4af',
        1.02,
        '📴',
        'alert'
      );
    }
  }

  /** Camper: potters & chats by the fire; bolts inside 200, cowers inside 72. */
  private updateCamper(en: Enemy, dt: number, distToPlayer: number): void {
    const p = this.player;
    if (distToPlayer <= 440 && !this.bestiary[en.kind].discovered) this.tryUnlockBestiary(en.kind);
    const spooked = distToPlayer < CAMPER_PANIC_RADIUS || en.hitFlash > 0;
    const cornered = spooked && distToPlayer < CAMPER_CORNER_RADIUS;
    const wasPanicked = en.residentPanic ?? false;
    if (spooked && !wasPanicked) {
      this.audio.playResearcherYelp();
      en.humanChatTimer = Math.min(en.humanChatTimer ?? 0.2, 0.12);
      this.campHumanVoiceCooldown = Math.min(this.campHumanVoiceCooldown, 0.2);
    }
    en.residentPanic = spooked;
    if (spooked) {
      if (cornered) {
        en.aiState = 'recover';
        en.humanMode = 'spook';
        en.vx *= 0.8;
        en.vy *= 0.8;
        en.angle = lerpAngle(en.angle, Math.atan2(p.y - en.y, p.x - en.x), Math.min(1, dt * 7));
      } else {
        en.aiState = 'approach';
        en.humanMode = 'spook';
        const away = Math.atan2(en.y - p.y, en.x - p.x) + Math.sin(this.time * 3.2 + en.id * 1.7) * 0.36;
        const speed = 168;
        en.angle = lerpAngle(en.angle, away, Math.min(1, dt * 8));
        en.vx = lerp(en.vx, Math.cos(away) * speed, Math.min(1, dt * 7));
        en.vy = lerp(en.vy, Math.sin(away) * speed, Math.min(1, dt * 7));
        en.humanChatTimer = (en.humanChatTimer ?? 0) - dt;
        if ((en.humanChatTimer ?? 0) <= 0 && this.campHumanVoiceCooldown <= 0) {
          this.playHumanLine(en, Math.random() < 0.6 ? 'alert' : 'hype', { gain: 1.08 });
          en.humanChatTimer = 3.4 + Math.random() * 2.4;
        }
      }
    } else {
      en.aiState = 'patrol';
      en.humanMode = 'calm';
      this.humanPatrol(en, dt, 34, 72);
      en.humanChatTimer = (en.humanChatTimer ?? 0) - dt;
      if ((en.humanChatTimer ?? 0) <= 0 && distToPlayer < CAMP_CHATTER_RADIUS && this.campHumanVoiceCooldown <= 0) {
        this.playHumanLine(en, 'idle', { gain: 0.95 });
        en.humanChatTimer = 6.5 + Math.random() * 5.5;
      }
    }
    en.x += en.vx * dt;
    en.y += en.vy * dt;
    en.gaitPhase += (Math.hypot(en.vx, en.vy) * dt) / 11;
    en.aggroState = spooked ? 'combat' : 'patrol';
    this.pushEnemyOutOfObstacles(en);
  }

  /** Vlogger: films the matriarch from a distance, backs away when she closes in; going live starts the stream. */
  private updateVlogger(en: Enemy, dt: number, distToPlayer: number): void {
    const p = this.player;
    if (distToPlayer <= 440 && !this.bestiary[en.kind].discovered) this.tryUnlockBestiary(en.kind);
    const sees = this.playerIsWeirdSighting() && distToPlayer <= CAMP_SIGHT_RADIUS;
    const wasRecording = en.humanRecording ?? false;
    en.humanRecording = sees;
    if (sees) {
      en.aiState = 'film';
      en.humanMode = 'film';
      if (!wasRecording) {
        // First frame with the weird creature in the viewfinder: "Chat— chat, are you seeing this?!"
        this.playHumanLine(en, 'alert', { gain: 1.14 });
        en.humanChatTimer = 5.5 + Math.random() * 2.5;
      }
      const toPlayer = Math.atan2(p.y - en.y, p.x - en.x);
      en.angle = lerpAngle(en.angle, toPlayer, Math.min(1, dt * 9));
      let moveAngle = toPlayer + Math.PI * 0.5;
      let speed = 30;
      if (distToPlayer < VLOGGER_FILM_BACKOFF) {
        // Keep filming, but scramble backwards as fast as possible.
        moveAngle = toPlayer + Math.PI + Math.sin(this.time * 2.6 + en.id * 1.7) * 0.36;
        speed = 152;
      } else if (distToPlayer > VLOGGER_FILM_APPROACH) {
        moveAngle = toPlayer;
        speed = 62;
      } else {
        moveAngle = toPlayer + Math.PI * 0.5 * (en.orbitDir || 1);
        speed = 30;
      }
      en.vx = lerp(en.vx, Math.cos(moveAngle) * speed, Math.min(1, dt * 6));
      en.vy = lerp(en.vy, Math.sin(moveAngle) * speed, Math.min(1, dt * 6));
      en.humanChatTimer = (en.humanChatTimer ?? 0) - dt;
      if ((en.humanChatTimer ?? 0) <= 0 && this.campHumanVoiceCooldown <= 0 && wasRecording) {
        this.playHumanLine(en, 'hype', { gain: 1.08 });
        en.humanChatTimer = 6.0 + Math.random() * 4.5;
      }
    } else {
      en.aiState = 'patrol';
      en.humanMode = 'calm';
      this.humanPatrol(en, dt, 34, 76);
      en.humanChatTimer = (en.humanChatTimer ?? 0) - dt;
      if ((en.humanChatTimer ?? 0) <= 0 && distToPlayer < CAMP_CHATTER_RADIUS && this.campHumanVoiceCooldown <= 0) {
        this.playHumanLine(en, 'idle', { gain: 0.95 });
        en.humanChatTimer = 6.5 + Math.random() * 6;
      }
    }
    en.x += en.vx * dt;
    en.y += en.vy * dt;
    en.gaitPhase += (Math.hypot(en.vx, en.vy) * dt) / 11;
    en.aggroState = sees ? 'combat' : 'patrol';
    this.pushEnemyOutOfObstacles(en);
  }

  /** The moment an adventure hunter spots the weird creature: the whole hunting party turns. */
  private humanDiscoversCreature(en: Enemy): void {
    if (en.humanDiscovered) return;
    const first = !this.campDiscovery;
    this.campDiscovery = true;
    for (const other of this.enemies) {
      if (other.kind !== 'adventurer' || other.aiState === 'ko' || other.humanDiscovered) continue;
      other.humanDiscovered = true;
      other.humanMode = 'discover';
      other.humanStateTimer = ADVENTURER_DISCOVER_DELAY + (other === en ? 0 : 0.45);
      other.aiState = 'patrol';
      other.vx = 0;
      other.vy = 0;
      other.humanRecording = false;
    }
    en.humanMode = 'discover';
    en.humanStateTimer = ADVENTURER_DISCOVER_DELAY;
    en.aiState = 'patrol';
    en.vx = 0;
    en.vy = 0;
    if (first) {
      this.alertLevel = clamp(this.alertLevel + ADVENTURER_DISCOVERY_ALERT, 0, 100);
      // The "not on any animal show" line takes priority over camp chatter.
      this.campHumanVoiceCooldown = 0;
      this.playHumanLine(en, 'alert', { gain: 1.2 });
      this.spawnFloatingText(
        this.player.x,
        this.player.y,
        'THE HUNT TURNS — THEY FOUND THE WEIRD CREATURE',
        '#fdba74',
        1.1,
        '🎯',
        'alert'
      );
      this.audio.playTelegraph();
    } else {
      this.playHumanLine(en, 'alert', { gain: 1.12 });
    }
  }

  /** One aimed rifle round from an adventure hunter. */
  private fireAdventurerShot(en: Enemy): void {
    const p = this.player;
    const a = Math.atan2(p.y - en.y, p.x - en.x);
    this.audio.playRifleShot();
    this.spawnFloatingText(
      en.x + Math.cos(a) * 26,
      en.y + Math.sin(a) * 26,
      '💥',
      '#fca5a5',
      0.9,
      undefined,
      undefined,
      en.radius * 3.2
    );
    this.projectiles.push({
      id: this.nextEntityId++,
      x: en.x + Math.cos(a) * (en.radius + 8),
      y: en.y + Math.sin(a) * (en.radius + 8),
      vx: Math.cos(a) * ADVENTURER_SHOT_SPEED,
      vy: Math.sin(a) * ADVENTURER_SHOT_SPEED,
      radius: 4,
      damage: ADVENTURER_SHOT_DAMAGE,
      life: 1.15,
      maxLife: 1.15,
      kind: 'dart',
      fromEnemy: true,
      sourceName: 'Adventure Hunter',
    });
    this.emitAcousticRipple(en.x + Math.cos(a) * 36, en.y + Math.sin(a) * 36, 90, 38, '#fca5a5');
    en.vx -= Math.cos(a) * 38;
    en.vy -= Math.sin(a) * 38;
  }

  /**
   * Adventure hunter: hunts deer/boar/dodos and ignores the matriarch completely until
   * it spots the weird creature (or is hit). Then: a beat of disbelief, "call it in"
   * (+alert, both hunters turn), and rifle fire while keeping its distance.
   */
  private updateAdventurer(en: Enemy, dt: number, distToPlayer: number): void {
    const p = this.player;
    if (distToPlayer <= 440 && !this.bestiary[en.kind].discovered) this.tryUnlockBestiary(en.kind);

    // --- Before discovery: hunting normal game, paying the matriarch no mind ---
    if (!en.humanDiscovered) {
      const sighted = this.playerIsWeirdSighting() && distToPlayer <= ADVENTURER_SIGHT_RADIUS;
      if (sighted || (this.campDiscovery && distToPlayer <= CAMP_SIGHT_RADIUS)) {
        this.humanDiscoversCreature(en);
      } else {
        en.humanMode = 'hunt';
        en.aiState = 'hunt';
        this.humanPatrol(en, dt, 30, 150);
        en.humanChatTimer = (en.humanChatTimer ?? 0) - dt;
        if ((en.humanChatTimer ?? 0) <= 0 && distToPlayer < CAMP_CHATTER_RADIUS && this.campHumanVoiceCooldown <= 0) {
          this.playHumanLine(en, 'idle', { gain: 0.95 });
          en.humanChatTimer = 7.5 + Math.random() * 6;
        }
        en.x += en.vx * dt;
        en.y += en.vy * dt;
        en.gaitPhase += (Math.hypot(en.vx, en.vy) * dt) / 11;
        en.aggroState = 'patrol';
        this.pushEnemyOutOfObstacles(en);
        return;
      }
    }

    // --- The beat of disbelief: frozen, staring at the thing that has never been on TV ---
    if (en.humanMode === 'discover') {
      en.aiState = 'patrol';
      en.vx *= 0.78;
      en.vy *= 0.78;
      en.angle = lerpAngle(en.angle, Math.atan2(p.y - en.y, p.x - en.x), Math.min(1, dt * 9));
      en.humanStateTimer = (en.humanStateTimer ?? 0) - dt;
      en.x += en.vx * dt;
      en.y += en.vy * dt;
      this.pushEnemyOutOfObstacles(en);
      if ((en.humanStateTimer ?? 0) <= 0) {
        en.humanMode = 'combat';
        en.aiState = 'approach';
        en.humanShotTimer = 0.2;
        en.humanChatTimer = 0;
      }
      return;
    }

    // --- Combat: hold a firing distance, shoulder the rifle, shoot, reposition ---
    en.humanMode = 'combat';
    const toPlayer = Math.atan2(p.y - en.y, p.x - en.x);
    const sees = this.playerIsWeirdSighting() && distToPlayer <= ADVENTURER_COMBAT_RANGE + 160;
    en.humanShotTimer = Math.max(0, (en.humanShotTimer ?? 0) - dt);

    if (en.aiState === 'aim') {
      // Planted, aiming: the only tell before a round lands. Face the player; slow sway.
      en.vx *= 0.7;
      en.vy *= 0.7;
      en.angle = lerpAngle(en.angle, toPlayer, Math.min(1, dt * 11));
      en.humanStateTimer = (en.humanStateTimer ?? 0) - dt;
      en.x += en.vx * dt;
      en.y += en.vy * dt;
      this.pushEnemyOutOfObstacles(en);
      if ((en.humanStateTimer ?? 0) <= 0) {
        this.fireAdventurerShot(en);
        en.aiState = 'approach';
        en.humanShotTimer = ADVENTURER_SHOT_COOLDOWN * (0.88 + Math.random() * 0.24);
        en.humanChatTimer = Math.min(en.humanChatTimer ?? 0, 0.05);
      }
      return;
    }

    en.aiState = 'approach';
    let moveAngle = toPlayer;
    let speed = 0;
    if (distToPlayer < ADVENTURER_KEEP_DISTANCE) {
      moveAngle = toPlayer + Math.PI + Math.sin(this.time * 2.2 + en.id) * 0.42;
      speed = 122;
    } else if (distToPlayer > ADVENTURER_KEEP_DISTANCE + 95) {
      moveAngle = toPlayer + Math.sin(this.time * 1.8 + en.id) * 0.35;
      speed = 108;
    } else {
      moveAngle = toPlayer + Math.PI * 0.5 * (en.orbitDir || 1);
      speed = 54;
    }
    if (!sees && distToPlayer > ADVENTURER_COMBAT_RANGE + 220) speed = 0;
    en.angle = lerpAngle(en.angle, toPlayer, Math.min(1, dt * 8));
    en.vx = lerp(en.vx, Math.cos(moveAngle) * speed, Math.min(1, dt * 6));
    en.vy = lerp(en.vy, Math.sin(moveAngle) * speed, Math.min(1, dt * 6));
    en.humanChatTimer = (en.humanChatTimer ?? 0) - dt;

    // Start a shot when in range and off cooldown. The 0.55 s aim wind-up is the dodge window.
    if (en.humanShotTimer <= 0 && sees && distToPlayer <= ADVENTURER_COMBAT_RANGE) {
      en.aiState = 'aim';
      en.humanStateTimer = ADVENTURER_SHOT_WINDUP;
      this.spawnFloatingText(en.x, en.y, 'AIMING', '#fca5a5', 0.82, '🎯', undefined, en.radius * 3.8);
      if (this.campHumanVoiceCooldown <= 0 && Math.random() < 0.55) {
        this.playHumanLine(en, 'hype', { gain: 1.12 });
      }
    } else if ((en.humanChatTimer ?? 0) <= 0 && distToPlayer < CAMP_CHATTER_RADIUS && this.campHumanVoiceCooldown <= 0) {
      this.playHumanLine(en, 'hype', { gain: 1.1 });
      en.humanChatTimer = 4.2 + Math.random() * 2.6;
    }

    en.x += en.vx * dt;
    en.y += en.vy * dt;
    en.gaitPhase += (Math.hypot(en.vx, en.vy) * dt) / 11;
    en.aggroState = 'combat';
    this.pushEnemyOutOfObstacles(en);
  }

  private updateCampHuman(en: Enemy, dt: number, distToPlayer: number): void {
    if (en.kind === 'camper') this.updateCamper(en, dt, distToPlayer);
    else if (en.kind === 'vlogger') this.updateVlogger(en, dt, distToPlayer);
    else this.updateAdventurer(en, dt, distToPlayer);
  }

  /** Spawns the Site-501 residents the first time the matriarch comes near the lab. */
  private updateSiteResidents(): void {
    this.residentChatCooldown = Math.max(0, this.residentChatCooldown - 0.4);
    if (this.siteResidentsSpawned) return;
    if (this.currentLayer !== 'surface') return;
    const site = getSiteLocation(this.seed);
    if (Math.hypot(this.player.x - site.x, this.player.y - site.y) > 1150) return;
    this.siteResidentsSpawned = true;
    // Three dodos pottering about the lab yard ...
    const dodos: Array<[number, number]> = [
      [215, -165],
      [-250, 150],
      [70, 250],
    ];
    // ... and three researchers keeping to the terminals.
    const researchers: Array<[number, number]> = [
      [-150, 120],
      [95, 205],
      [195, 55],
    ];
    for (const [ox, oy] of dodos) this.spawnEnemyAtRing(0, 'dodo', site.x + ox, site.y + oy);
    for (const [ox, oy] of researchers) this.spawnEnemyAtRing(0, 'researcher', site.x + ox, site.y + oy);
    this.spawnFloatingText(
      this.player.x,
      this.player.y,
      'Something is still alive at Site-501',
      '#fde047',
      1.05,
      '🐦',
      'alert'
    );
  }

  /**
   * The surviving professors' voices carry through the ruins: near Site-501 a
   * calm researcher mutters a line every few seconds — panned to their side of
   * the matriarch, muffled and echoed with distance, with a caption at their
   * spot so the player can tell who is speaking. Researchers who are already
   * spooked yelp in updatePassiveResident(), so only calm ones feed this layer.
   */
  private updateLabVoices(dt: number): void {
    this.labVoiceTimer = Math.max(0, this.labVoiceTimer - dt);
    if (this.currentLayer !== 'surface') return;
    const p = this.player;
    const site = getSiteLocation(this.seed);
    const distToSite = Math.hypot(p.x - site.x, p.y - site.y);
    if (distToSite > LAB_VOICE_RADIUS) {
      if (this.labVoiceTimer <= 0) this.labVoiceTimer = 0.4;
      return;
    }
    // Warm the clip cache as soon as the lab is in earshot (fetch only; decoding is lazy).
    if (!this.labVoiceClipsPreloaded) {
      this.labVoiceClipsPreloaded = true;
      this.audio.preloadVoiceClips(allResearcherClipIds());
    }
    if (this.labVoiceTimer > 0) return;
    const speakers = this.enemies.filter((e) => e.kind === 'researcher' && e.aiState === 'patrol');
    const speaker = speakers.length > 0 ? speakers[Math.floor(Math.random() * speakers.length)] : null;
    if (!speaker) {
      this.labVoiceTimer = 0.9;
      return;
    }
    const dx = speaker.x - p.x;
    const dy = speaker.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 580) {
      this.labVoiceTimer = 0.9;
      return;
    }
    // Leave room for the clip to finish before the next muttering (clips run ~2-4 s).
    this.labVoiceTimer = 3.0 + Math.random() * 3.0;
    const slot = researcherSlot(speaker.id);
    const lineIndex = Math.floor(Math.random() * LAB_VOICE_LINES.length);
    const clip = labClip(lineIndex, slot);
    const pan = computeVoicePan(p.angle, dx, dy);
    const distance = computeVoiceDistance(dist);
    this.audio.playVoiceClip(clip.id, {
      pan,
      distance,
      gain: 0.95,
      fallback: {
        pitch: RESEARCHER_VOICES[slot]?.fallbackPitch ?? 138,
        pan,
        distance,
        mode: 'speak',
        syllables: 3 + Math.floor(Math.random() * 3),
      },
    });
    this.spawnFloatingText(speaker.x, speaker.y, clip.text, '#e2e8f0', 0.92, '🗣️', undefined, speaker.radius * 3.4);
  }

  /**
   * Dodos and surviving researchers: harmless wanderers. They potter around
   * home, scatter when the matriarch comes close, chatter nervously and — for
   * researchers — freeze and cower when cornered.
   */
  private updatePassiveResident(en: Enemy, dt: number, distToPlayer: number): void {
    const p = this.player;
    if (distToPlayer <= 440 && !this.bestiary[en.kind].discovered) {
      this.tryUnlockBestiary(en.kind);
    }
    const isDodo = en.kind === 'dodo';
    const panicDist = isDodo ? 165 : 200;
    const spooked = distToPlayer < panicDist || en.hitFlash > 0;
    const cornered = !isDodo && spooked && distToPlayer < 78;

    // One-shot vocal cues: first fright (a squawk / yelp) and a cornered researcher's whimper.
    const wasPanicked = en.residentPanic ?? false;
    if (spooked && !wasPanicked) {
      if (isDodo) {
        this.audio.playDodoSquawk();
        this.audio.playDodoFlutter();
      } else {
        this.audio.playResearcherYelp();
      }
      this.residentChatCooldown = Math.max(this.residentChatCooldown, isDodo ? 1.8 : 2.4);
    }
    en.residentPanic = spooked;
    if (!isDodo) {
      const wasCowering = en.residentCowering ?? false;
      if (cornered && !wasCowering) {
        this.audio.playResearcherCower();
        this.residentChatCooldown = Math.max(this.residentChatCooldown, 2.0);
      }
      en.residentCowering = cornered;
    }

    if (spooked) {
      if (cornered) {
        // Too close: freeze, crouch and shield their head.
        en.aiState = 'recover';
        en.vx *= 0.8;
        en.vy *= 0.8;
        en.angle = lerpAngle(en.angle, Math.atan2(p.y - en.y, p.x - en.x), Math.min(1, dt * 7));
      } else {
        en.aiState = 'approach';
        // Bolt away from the player with a slight weave so they don't run in lines.
        const away =
          Math.atan2(en.y - p.y, en.x - p.x) + Math.sin(this.time * 3.2 + en.id * 1.7) * 0.38;
        const speed = isDodo ? 172 : 162;
        en.angle = lerpAngle(en.angle, away, Math.min(1, dt * 8));
        en.vx = lerp(en.vx, Math.cos(away) * speed, Math.min(1, dt * 7));
        en.vy = lerp(en.vy, Math.sin(away) * speed, Math.min(1, dt * 7));
        // Nervous chatter, shared cooldown so the room doesn't babble at once.
        if (this.residentChatCooldown <= 0 && distToPlayer < 215) {
          this.residentChatCooldown = isDodo ? 2.8 : 3.4;
          if (isDodo) {
            const line = DODO_CHATTER[Math.floor(Math.random() * DODO_CHATTER.length)];
            this.spawnFloatingText(en.x, en.y, line, '#fde047', 1.0, undefined, undefined, en.radius * 2.6);
            this.audio.playDodoSquawk();
            if (Math.random() < 0.5) this.audio.playDodoFlutter();
          } else {
            // A real spoken line in the survivor's own voice, panned and muffled by distance.
            const slot = researcherSlot(en.id);
            const clip = panicClip(Math.floor(Math.random() * RESEARCHER_PANIC_LINES.length), slot);
            const pan = computeVoicePan(p.angle, en.x - p.x, en.y - p.y);
            const distance = computeVoiceDistance(distToPlayer);
            this.audio.playVoiceClip(clip.id, {
              pan,
              distance,
              gain: 0.95,
              fallback: {
                pitch: RESEARCHER_VOICES[slot]?.fallbackPitch ?? 138,
                pan,
                distance,
                mode: 'shout',
                syllables: 3,
              },
            });
            this.spawnFloatingText(en.x, en.y, clip.text, '#e2e8f0', 0.9, undefined, undefined, en.radius * 2.6);
            if (cornered) this.audio.playResearcherCower();
          }
        }
      }
    } else {
      // Calm: potter about near home, pausing to peck / take notes.
      en.aiState = 'patrol';
      en.stateTimer -= dt;
      const dx = en.patrolTargetX - en.x;
      const dy = en.patrolTargetY - en.y;
      const d = Math.hypot(dx, dy);
      if (d < 18 || en.stateTimer <= 0) {
        en.stateTimer = 1.4 + Math.random() * 2.4;
        const wa = Math.random() * Math.PI * 2;
        const wd = 24 + Math.random() * 96;
        en.patrolTargetX = en.homeX + Math.cos(wa) * wd;
        en.patrolTargetY = en.homeY + Math.sin(wa) * wd;
        en.vx *= 0.5;
        en.vy *= 0.5;
      } else {
        const a = Math.atan2(dy, dx);
        en.angle = lerpAngle(en.angle, a, Math.min(1, dt * 4));
        const speed = isDodo ? 44 : 38;
        en.vx = lerp(en.vx, Math.cos(a) * speed, Math.min(1, dt * 5));
        en.vy = lerp(en.vy, Math.sin(a) * speed, Math.min(1, dt * 5));
      }
      // Drift back toward home if it wandered far (e.g., after a chase).
      if (Math.hypot(en.x - en.homeX, en.y - en.homeY) > 300) {
        en.patrolTargetX = en.homeX;
        en.patrolTargetY = en.homeY;
      }
    }

    en.x += en.vx * dt;
    en.y += en.vy * dt;
    en.gaitPhase += (Math.hypot(en.vx, en.vy) * dt) / 11;
    en.aggroState = spooked ? 'combat' : 'patrol';
    this.pushEnemyOutOfObstacles(en);
  }

  /** Wind streaks that mark the lane and reach of the Prime's telegraphed wind dash. */
  private emitWindDashTelegraph(en: Enemy, tx: number, ty: number, reachLimit?: number): void {
    const dx = tx - en.x;
    const dy = ty - en.y;
    const rawDist = Math.hypot(dx, dy) || 1;
    const ux = dx / rawDist;
    const uy = dy / rawDist;
    const reach = Math.max(60, Math.min(rawDist, reachLimit ?? WIND_DASH_SPEED * WIND_DASH_LUNGE_SECONDS));
    for (let i = 0; i < 14; i++) {
      const f = (i + 0.5) / 14;
      this.spawnParticle({
        x: en.x + ux * reach * f + (Math.random() - 0.5) * 26,
        y: en.y + uy * reach * f + (Math.random() - 0.5) * 26,
        z: 8 + Math.random() * 26,
        vx: ux * 80 + (Math.random() - 0.5) * 26,
        vy: uy * 80 + (Math.random() - 0.5) * 26,
        vz: 8 + Math.random() * 16,
        size: 2.4 + Math.random() * 2.4,
        color: i % 3 === 0 ? '#e0f2fe' : '#67e8f9',
        alpha: 0.92,
        maxLife: 0.72,
        gravity: -8,
        kind: 'spark',
      });
    }
    // A ring at the far end of the indicated lane shows how far the dash will reach.
    this.emitAcousticRipple(en.x + ux * reach, en.y + uy * reach, 96, 38, '#67e8f9');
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
    if (this.lifeStage === 'egg') return;
    if (p.invulnTimer > 0 || this.phase !== 'playing') return;
    // The cocoon shell is a resting stage: it eats most of the damage rather than fighting.
    if (this.lifeStage === 'cocoon') {
      const shell = Math.max(COCOON_DAMAGE_REDUCTION, this.formPassive('cocoonDamageReduction', 'max'));
      amount *= 1 - shell;
    }
    // A clasper clinging to cover is hunkered down behind it.
    if (this.latchTarget?.kind === 'prop' && this.formPassiveFlag('stealthCling')) amount *= 0.5;
    p.hp = clamp(p.hp - amount, 0, p.maxHp);
    this.lastHurtAt = this.elapsedSec;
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

      if ((en.layer ?? 'surface') !== this.currentLayer) {
        continue;
      }

      const distToPlayer = Math.hypot(p.x - en.x, p.y - en.y);
      // Site residents stay put for the whole run (so the living Site-501 survives a cave trip).
      const isSiteResident = en.kind === 'dodo' || en.kind === 'researcher';
      // The Jungle Campsite humans (campers, vloggers, adventure hunters) also persist.
      const isCampHuman = this.isCampHuman(en);
      if (en.kind !== 'boss' && en.kind !== 'ultra' && !isSiteResident && !isCampHuman && distToPlayer > 1450) {
        this.enemies.splice(i, 1);
        continue;
      }

      // Living Site-501 residents (dodos, surviving researchers): harmless wanderers
      // with their own calm / panic behaviour instead of the hostile AI below.
      if (isSiteResident) {
        this.updatePassiveResident(en, dt, distToPlayer);
        continue;
      }

      // Jungle-camp humans: campers potter & bolt, vloggers film and go live,
      // adventure hunters hunt game until they spot the weird creature.
      if (isCampHuman) {
        this.updateCampHuman(en, dt, distToPlayer);
        continue;
      }

      const pAlt = p.altZ2D ?? this.getLayerGroundHeight2D(p.x, p.y, this.currentLayer);
      const enAlt = en.altZ2D ?? this.getLayerGroundHeight2D(en.x, en.y, this.currentLayer);
      const sameAltBand = this.currentLayer === 'cavern' || Math.abs(enAlt - pAlt) <= 165;

      if (distToPlayer <= 440 && sameAltBand && !this.bestiary[en.kind].discovered) {
        this.tryUnlockBestiary(en.kind);
      }

      en.disengageCooldown = Math.max(0, en.disengageCooldown - dt);
      en.alertedByNoiseTimer = Math.max(0, (en.alertedByNoiseTimer ?? 0) - dt);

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
      for (const chunk of this.getActiveLayerChunks()) {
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

        if (en.kind === 'sky_skimmer') {
          const hoverZ = (en.homeAltZ ?? enAlt) + Math.sin(this.time * 2.6 + en.id) * 14;
          en.altZ2D = lerp(enAlt, hoverZ, Math.min(1, dt * 4));
        } else if (en.kind === 'crag_raptor' && this.currentLayer === 'surface') {
          en.altZ2D = this.getEffectiveSurfaceSupport2D(en.x, en.y, en.homeAltZ ?? enAlt);
        }

        if (en.disengageCooldown <= 0 && sameAltBand) {
          let sightRadius = en.aggroSightRadius * (matStats.silentMovement ? 0.75 : 1.0);
          if (inStealthNest) sightRadius *= 0.32;
          if (inDefenseNest && (n?.scentAlertOutside ?? 0) <= 0) sightRadius *= 0.55;

          let spotted = distToPlayer <= sightRadius;
          if (!spotted && en.kind === 'hunter' && !inStealthNest) {
            spotted = isTargetInCone(en.x, en.y, en.spotlightAngle ?? en.angle, en.aggroSightRadius + 85, 0.42, p.x, p.y, p.radius);
          }
          if (!spotted && en.kind === 'cave_stalker' && p.isBreathing && !inStealthNest && distToPlayer <= 390) {
            spotted = true;
            en.alertedByNoiseTimer = 2.0;
          }
          if (!spotted && en.kind !== 'vine' && !inStealthNest) {
            const acousticThreshold = en.kind === 'cave_stalker' ? 26 : 58;
            const rangeMult = en.kind === 'cave_stalker' ? 1.15 : 0.82;
            for (const rp of this.acousticRipples) {
              if (rp.altZ2D !== undefined && Math.abs(rp.altZ2D - enAlt) > 175) continue;
              if (rp.loudness >= acousticThreshold && Math.hypot(rp.x - en.x, rp.y - en.y) <= rp.maxRadius * rangeMult) {
                spotted = true;
                en.alertedByNoiseTimer = 2.0;
                break;
              }
            }
          }

          if (spotted && this.latchTarget?.kind === 'prop') spotted = false;

          if (spotted) {
            en.aggroState = 'combat';
            en.leashTimer = 0;
            en.aiState =
              en.kind === 'spitter' || en.kind === 'hunter' || en.kind === 'sky_skimmer'
                ? 'kite'
                : en.kind === 'vine'
                  ? 'patrol'
                  : 'approach';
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
      } else if (en.kind === 'boss' || en.kind === 'ultra') {
        // The Prime — and her gigantic elder, the Ultra — have three tongues: an ember
        // slam (close), a brood mortar fan (mid) and a wind dash (mid), each with its
        // own colour tell. The Ultra's are bigger, longer and far more lethal.
        const isUltra = en.kind === 'ultra';
        const attackerName = isUltra ? 'Gigantic Ultra' : 'Apex Dreadgorgon';
        const emberRange = isUltra ? 138 : WIND_DASH_MIN_RANGE;
        const midMaxRange = isUltra ? 560 : WIND_DASH_MAX_RANGE;
        const emberWindup = isUltra ? 0.86 : 0.72;
        const emberRadius = isUltra ? 112 : 88;
        const emberKnockback = isUltra ? 560 : 420;
        const emberRecover = isUltra ? 1.05 : 1.2;
        const broodWindup = isUltra ? 0.72 : 0.65;
        const broodBolts = isUltra ? 12 : 8;
        const broodDamage = isUltra ? 24 : 18;
        const broodSpeed = isUltra ? 245 : 260;
        const broodRadius = isUltra ? 11 : 9;
        const broodLife = isUltra ? 1.9 : 1.7;
        const broodRecover = isUltra ? 1.45 : 1.6;
        const windWindup = isUltra ? 0.7 : WIND_DASH_WINDUP_SECONDS;
        const windSpeed = isUltra ? 720 : WIND_DASH_SPEED;
        const windLunge = isUltra ? 0.44 : WIND_DASH_LUNGE_SECONDS;
        const windHitPadding = isUltra ? 20 : WIND_DASH_HIT_PADDING;
        const windDamageMult = isUltra ? 0.78 : WIND_DASH_DAMAGE_MULT;
        const windKnockback = isUltra ? 520 : WIND_DASH_KNOCKBACK;
        const windRecoverMiss = isUltra ? 1.2 : WIND_DASH_RECOVER_SECONDS;
        const windRecoverHit = isUltra ? 1.3 : WIND_DASH_RECOVER_HIT_SECONDS;
        if (en.aiState === 'approach') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * (isUltra ? 3 : 4)));
          en.vx = lerp(en.vx, Math.cos(angleToPlayer) * en.speed * speedMod, Math.min(1, dt * 4.5));
          en.vy = lerp(en.vy, Math.sin(angleToPlayer) * en.speed * speedMod, Math.min(1, dt * 4.5));
          if (distToPlayer < emberRange && en.stateTimer <= 0) {
            // Ember tongue — ground slam under the player.
            en.aiState = 'windup';
            en.stateTimer = emberWindup;
            en.telegraphX = p.x;
            en.telegraphY = p.y;
            this.audio.playTelegraph();
            this.spawnFloatingText(en.x, en.y, '🔥 EMBER TONGUE', '#fb923c', 1.15, undefined, undefined, en.radius * 2.6);
            this.emitAcousticRipple(en.x, en.y, isUltra ? 280 : 190, 70, '#fb923c');
          } else if (distToPlayer >= emberRange && distToPlayer < midMaxRange && en.stateTimer <= 0) {
            this.bossAttackCycle += 1;
            if (this.bossAttackCycle % 2 === 0) {
              // Brood tongue — a fan of bio-mortar shells.
              en.aiState = 'barrage';
              en.stateTimer = broodWindup;
              en.telegraphX = en.x;
              en.telegraphY = en.y;
              this.audio.playTelegraph();
              this.spawnFloatingText(en.x, en.y, '🌀 BROOD TONGUE', '#a78bfa', 1.15, undefined, undefined, en.radius * 2.6);
              this.emitAcousticRipple(en.x, en.y, isUltra ? 250 : 170, 64, '#a78bfa');
            } else {
              // Wind tongue — a telegraphed dash across the ground.
              en.aiState = 'charge';
              en.stateTimer = windWindup;
              en.telegraphX = p.x;
              en.telegraphY = p.y;
              this.audio.playTelegraph();
              this.audio.playWindCharge();
              this.emitWindDashTelegraph(en, p.x, p.y, isUltra ? windSpeed * windLunge : undefined);
              this.spawnFloatingText(en.x, en.y, '🌪 WIND TONGUE', '#67e8f9', 1.15, undefined, undefined, en.radius * 2.6);
              this.emitAcousticRipple(en.x, en.y, isUltra ? 250 : 170, 64, '#67e8f9');
            }
          }
        } else if (en.aiState === 'windup') {
          en.vx *= 0.8;
          en.vy *= 0.8;
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = emberRecover;
            this.trauma = Math.min(1, this.trauma + (isUltra ? 0.62 : 0.45));
            this.emitAcousticRipple(en.telegraphX, en.telegraphY, isUltra ? 520 : 420, 92, '#f97316');
            if (Math.hypot(p.x - en.telegraphX, p.y - en.telegraphY) <= emberRadius + p.radius) {
              this.damagePlayer(en.damage, attackerName, angleToPlayer, emberKnockback, en);
            }
          }
        } else if (en.aiState === 'barrage') {
          en.vx *= 0.8;
          en.vy *= 0.8;
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = broodRecover;
            this.emitAcousticRipple(en.x, en.y, isUltra ? 480 : 400, 90, '#a78bfa');
            for (let m = 0; m < broodBolts; m++) {
              const a = (m / broodBolts) * Math.PI * 2 + angleToPlayer;
              this.projectiles.push({
                id: this.nextEntityId++,
                x: en.x + Math.cos(a) * 28,
                y: en.y + Math.sin(a) * 28,
                vx: Math.cos(a) * broodSpeed,
                vy: Math.sin(a) * broodSpeed,
                radius: broodRadius,
                damage: broodDamage,
                life: broodLife,
                maxLife: broodLife,
                kind: 'mortar',
                fromEnemy: true,
                sourceName: attackerName,
              });
            }
          }
        } else if (en.aiState === 'charge') {
          en.vx *= 0.82;
          en.vy *= 0.82;
          en.angle = lerpAngle(en.angle, Math.atan2(en.telegraphY - en.y, en.telegraphX - en.x), Math.min(1, dt * 8));
          if (en.stateTimer <= 0) {
            const dashA = Math.atan2(en.telegraphY - en.y, en.telegraphX - en.x);
            en.angle = dashA;
            en.aiState = 'lunge';
            en.stateTimer = windLunge;
            en.vx = Math.cos(dashA) * windSpeed;
            en.vy = Math.sin(dashA) * windSpeed;
            this.audio.playWindDash();
            en.telegraphX = en.x;
            en.telegraphY = en.y;
            this.emitAcousticRipple(en.x, en.y, isUltra ? 320 : 240, 60, '#67e8f9');
          }
        } else if (en.aiState === 'lunge') {
          // A streaming wind trail behind the dash.
          if (en.stateTimer > 0.05) {
            const trailCount = isUltra ? 3 : 2;
            const spread = isUltra ? 74 : 44;
            for (let t = 0; t < trailCount; t++) {
              this.spawnParticle({
                x: en.x + (Math.random() - 0.5) * spread,
                y: en.y + (Math.random() - 0.5) * spread,
                z: 8 + Math.random() * 30,
                vx: -en.vx * 0.14 + (Math.random() - 0.5) * 30,
                vy: -en.vy * 0.14 + (Math.random() - 0.5) * 30,
                vz: 6 + Math.random() * 14,
                size: 2 + Math.random() * 3,
                color: t === 0 ? '#e0f2fe' : '#67e8f9',
                alpha: 0.9,
                maxLife: 0.34,
                gravity: -6,
                kind: 'spark',
              });
            }
          }
          if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = windRecoverMiss;
            en.vx *= 0.3;
            en.vy *= 0.3;
          } else if (distToPlayer <= p.radius + en.radius + windHitPadding) {
            this.damagePlayer(
              en.damage * windDamageMult,
              attackerName,
              Math.atan2(p.y - en.y, p.x - en.x),
              windKnockback,
              en
            );
            en.aiState = 'recover';
            en.stateTimer = windRecoverHit;
            en.vx *= 0.2;
            en.vy *= 0.2;
            this.emitAcousticRipple(p.x, p.y, isUltra ? 300 : 220, 70, '#67e8f9');
          }
        } else if (en.stateTimer <= 0) {
          en.aiState = 'approach';
          en.stateTimer = 1.1;
        }
      } else if (en.kind === 'cave_stalker') {
        if (en.aiState === 'approach' || en.aiState === 'orbit') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 9));
          let desiredVx = 0;
          let desiredVy = 0;
          if (distToPlayer > 170) {
            desiredVx = Math.cos(angleToPlayer) * en.speed * speedMod;
            desiredVy = Math.sin(angleToPlayer) * en.speed * speedMod;
            en.aiState = 'approach';
          } else {
            en.aiState = 'orbit';
            const tang = angleToPlayer + Math.PI * 0.45 * en.orbitDir;
            desiredVx = Math.cos(tang) * en.speed * 0.94 * speedMod;
            desiredVy = Math.sin(tang) * en.speed * 0.94 * speedMod;
            if (en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
              en.aiState = 'windup';
              en.stateTimer = 0.34;
              en.hasToken = true;
              activeAttackers++;
              en.telegraphX = en.x + Math.cos(angleToPlayer) * 210;
              en.telegraphY = en.y + Math.sin(angleToPlayer) * 210;
              this.audio.playTelegraph();
            }
          }
          en.vx = lerp(en.vx, desiredVx, Math.min(1, dt * 8));
          en.vy = lerp(en.vy, desiredVy, Math.min(1, dt * 8));
        } else if (en.aiState === 'windup') {
          en.vx *= 0.8;
          en.vy *= 0.8;
          if (en.stateTimer <= 0) {
            en.aiState = 'lunge';
            en.stateTimer = 0.3;
            const lungeA = Math.atan2(en.telegraphY - en.y, en.telegraphX - en.x);
            en.angle = lungeA;
            en.vx = Math.cos(lungeA) * 560;
            en.vy = Math.sin(lungeA) * 560;
            this.emitAcousticRipple(en.x, en.y, 210, 62, '#c084fc');
          }
        } else if (en.aiState === 'lunge') {
          if (distToPlayer <= p.radius + en.radius + 7) {
            this.damagePlayer(en.damage, 'Blind Cave Stalker', en.angle, 240, en);
            en.aiState = 'recover';
            en.stateTimer = 0.85;
            en.hasToken = false;
          } else if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 0.75;
            en.hasToken = false;
          }
        } else if (en.aiState === 'recover') {
          en.vx *= 0.88;
          en.vy *= 0.88;
          if (en.stateTimer <= 0) {
            en.aiState = 'orbit';
            en.stateTimer = 0.95 + Math.random() * 0.8;
          }
        }
      } else if (en.kind === 'crystal_beetle') {
        if (en.aiState === 'approach') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 4.5));
          en.vx = lerp(en.vx, Math.cos(angleToPlayer) * en.speed * speedMod, Math.min(1, dt * 5));
          en.vy = lerp(en.vy, Math.sin(angleToPlayer) * en.speed * speedMod, Math.min(1, dt * 5));
          if (distToPlayer < 110 && en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
            en.aiState = 'windup';
            en.stateTimer = 0.58;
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
            en.aiState = 'lunge';
            en.stateTimer = 0.34;
            const ramA = Math.atan2(en.telegraphY - en.y, en.telegraphX - en.x);
            en.angle = ramA;
            en.vx = Math.cos(ramA) * 390;
            en.vy = Math.sin(ramA) * 390;
          }
        } else if (en.aiState === 'lunge') {
          if (distToPlayer <= p.radius + en.radius + 10) {
            this.damagePlayer(en.damage, 'Crystal Beetle', en.angle, 330, en);
            this.trauma = Math.min(1, this.trauma + 0.22);
            this.emitAcousticRipple(en.x, en.y, 290, 76, '#22d3ee');
            en.aiState = 'recover';
            en.stateTimer = 1.15;
            en.hasToken = false;
          } else if (en.stateTimer <= 0) {
            en.aiState = 'recover';
            en.stateTimer = 1.0;
            en.hasToken = false;
          }
        } else if (en.aiState === 'recover') {
          en.vx *= 0.86;
          en.vy *= 0.86;
          if (en.stateTimer <= 0) {
            en.aiState = 'approach';
            en.stateTimer = 0.85;
          }
        }
      } else if (en.kind === 'sky_skimmer') {
        const hoverTargetZ = pAlt + 18 + Math.sin(this.time * 3.4 + en.id) * 10;
        en.altZ2D = lerp(enAlt, hoverTargetZ, Math.min(1, dt * 4.5));
        if (en.aiState === 'kite' || en.aiState === 'approach') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 9));
          const orbitTang = angleToPlayer + Math.PI * 0.48 * en.orbitDir;
          let moveVx = Math.cos(orbitTang) * en.speed * 0.9;
          let moveVy = Math.sin(orbitTang) * en.speed * 0.9;
          if (distToPlayer > 235) {
            moveVx = Math.cos(angleToPlayer) * en.speed;
            moveVy = Math.sin(angleToPlayer) * en.speed;
          } else if (distToPlayer < 115) {
            moveVx = -Math.cos(angleToPlayer) * en.speed * 0.8;
            moveVy = -Math.sin(angleToPlayer) * en.speed * 0.8;
          }
          en.vx = lerp(en.vx, moveVx * speedMod, Math.min(1, dt * 7));
          en.vy = lerp(en.vy, moveVy * speedMod, Math.min(1, dt * 7));
          if (distToPlayer < 310 && en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
            en.aiState = 'windup';
            en.stateTimer = 0.42;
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
            en.aiState = 'lunge';
            en.stateTimer = 0.34;
            const swoopA = Math.atan2(en.telegraphY - en.y, en.telegraphX - en.x);
            en.angle = swoopA;
            en.vx = Math.cos(swoopA) * 490;
            en.vy = Math.sin(swoopA) * 490;
          }
        } else if (en.aiState === 'lunge') {
          if (distToPlayer <= p.radius + en.radius + 8 && Math.abs(enAlt - pAlt) < 95) {
            this.damagePlayer(en.damage, 'Sky Skimmer', en.angle, 210, en);
            en.aiState = 'recover';
            en.stateTimer = 0.95;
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
            en.aiState = 'kite';
            en.stateTimer = 1.0 + Math.random() * 0.7;
          }
        }
      } else if (en.kind === 'crag_raptor') {
        const ledgeTargetZ = this.getEffectiveSurfaceSupport2D(en.x, en.y, pAlt);
        en.altZ2D = lerp(enAlt, ledgeTargetZ, Math.min(1, dt * 8));
        if (en.aiState === 'approach' || en.aiState === 'orbit') {
          en.angle = lerpAngle(en.angle, angleToPlayer, Math.min(1, dt * 8));
          let desiredVx = Math.cos(angleToPlayer) * en.speed * speedMod;
          let desiredVy = Math.sin(angleToPlayer) * en.speed * speedMod;
          if (distToPlayer <= 165) {
            en.aiState = 'orbit';
            const tang = angleToPlayer + Math.PI * 0.42 * en.orbitDir;
            desiredVx = Math.cos(tang) * en.speed * 0.9;
            desiredVy = Math.sin(tang) * en.speed * 0.9;
            if (en.stateTimer <= 0 && activeAttackers < MAX_CONCURRENT_ATTACKERS) {
              en.aiState = 'windup';
              en.stateTimer = 0.38;
              en.hasToken = true;
              activeAttackers++;
              en.telegraphX = en.x + Math.cos(angleToPlayer) * 215;
              en.telegraphY = en.y + Math.sin(angleToPlayer) * 215;
              this.audio.playTelegraph();
            }
          } else {
            en.aiState = 'approach';
          }
          en.vx = lerp(en.vx, desiredVx, Math.min(1, dt * 8));
          en.vy = lerp(en.vy, desiredVy, Math.min(1, dt * 8));
        } else if (en.aiState === 'windup') {
          en.vx *= 0.8;
          en.vy *= 0.8;
          if (en.stateTimer <= 0) {
            en.aiState = 'lunge';
            en.stateTimer = 0.3;
            const lungeA = Math.atan2(en.telegraphY - en.y, en.telegraphX - en.x);
            en.angle = lungeA;
            en.vx = Math.cos(lungeA) * 530;
            en.vy = Math.sin(lungeA) * 530;
            this.emitAcousticRipple(en.x, en.y, 220, 62, '#38bdf8', false, undefined, enAlt);
          }
        } else if (en.aiState === 'lunge') {
          if (distToPlayer <= p.radius + en.radius + 8 && Math.abs(enAlt - pAlt) < 95) {
            this.damagePlayer(en.damage, 'Crag Raptor', en.angle, 260, en);
            en.aiState = 'recover';
            en.stateTimer = 0.85;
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
            en.stateTimer = 0.95 + Math.random() * 0.7;
          }
        }
      }

      en.x += en.vx * dt;
      en.y += en.vy * dt;
      en.gaitPhase += (Math.hypot(en.vx, en.vy) * dt) / 12;
      this.pushEnemyOutOfObstacles(en);
    }
  }

  private pushEnemyOutOfObstacles(en: Enemy): void {
    const enLayer = en.layer ?? 'surface';
    const enAlt = en.altZ2D ?? this.getLayerGroundHeight2D(en.x, en.y, enLayer);
    const chunks = enLayer === 'cavern' ? this.activeCavernChunks : [...this.activeChunks, ...this.activeSkyChunks];
    for (const chunk of chunks) {
      for (const prop of chunk.props) {
        if (!prop.solid) continue;
        const propZ = prop.altZ2D ?? this.getLayerGroundHeight2D(prop.x, prop.y, enLayer);
        if (enLayer === 'surface' && Math.abs(propZ - enAlt) > 105) continue;
        const res = resolveCircleObstaclePush(en.x, en.y, en.radius, prop.x, prop.y, prop.radius);
        if (res.collided) {
          en.x = res.x;
          en.y = res.y;
        }
      }
    }
    if (enLayer === 'cavern') {
      const cavPush = resolveCavernWallPush(en.x, en.y, en.radius, this.seed, this.caveEntrances);
      if (cavPush.collided) {
        en.x = cavPush.x;
        en.y = cavPush.y;
      }
    }

    const n = this.nest;
    if (!n || (n.layer ?? 'surface') !== enLayer) return;
    const nestZ = n.altZ2D ?? this.getLayerGroundHeight2D(n.x, n.y, enLayer);
    if (enLayer === 'surface' && Math.abs(nestZ - enAlt) > 120) return;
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
      const prLayer = pr.layer ?? 'surface';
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

      const prSurf = this.getLayerGroundHeight2D(pr.x, pr.y, prLayer);
      const prAlt = pr.z !== undefined ? prSurf + pr.z : pr.altZ2D ?? prSurf;

      if (pr.life <= 0) {
        if (pr.kind === 'player_acid') {
          this.detonateAcidSpit(pr.x, pr.y, undefined, prAlt);
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      if (!pr.fromEnemy) {
        let hitEnemy: Enemy | undefined;
        for (const en of this.enemies) {
          if (en.aiState === 'ko' || (en.layer ?? 'surface') !== prLayer) continue;
          const enAlt = en.altZ2D ?? this.getLayerGroundHeight2D(en.x, en.y, prLayer);
          if (prLayer === 'surface' && Math.abs(enAlt - prAlt) > 120) continue;
          if (Math.hypot(pr.x - en.x, pr.y - en.y) <= pr.radius + en.radius) {
            hitEnemy = en;
            break;
          }
        }
        if (hitEnemy) {
          if (pr.kind === 'player_acid') {
            this.detonateAcidSpit(pr.x, pr.y, hitEnemy, hitEnemy.altZ2D ?? prAlt);
          } else {
            this.damageEnemy(hitEnemy, pr.damage, Math.atan2(pr.vy, pr.vx), 60, true, 'brood');
          }
          this.projectiles.splice(i, 1);
          continue;
        }
      } else if (
        prLayer === this.currentLayer &&
        Math.hypot(pr.x - p.x, pr.y - p.y) <= pr.radius + p.radius &&
        p.elev < 28 &&
        (prLayer !== 'surface' || Math.abs((p.altZ2D ?? prSurf) - prAlt) < 120)
      ) {
        const srcName =
          pr.kind === 'mortar'
            ? (pr.sourceName ?? 'Apex Dreadgorgon')
            : pr.kind === 'dart' || pr.kind === 'net'
              ? (pr.sourceName ?? 'Expedition Tracker')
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
            layer: prLayer,
            altZ2D: prAlt,
          });
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      // World prop impact check
      let hitProp = false;
      const chunks = prLayer === 'cavern' ? this.activeCavernChunks : [...this.activeChunks, ...this.activeSkyChunks];
      for (const chunk of chunks) {
        for (const prop of chunk.props) {
          const checkHit = pr.kind === 'player_acid' ? prop.kind !== 'acid_pool' : prop.solid;
          const propZ = prop.altZ2D ?? this.getLayerGroundHeight2D(prop.x, prop.y, prLayer);
          if (prLayer === 'surface' && Math.abs(propZ - prAlt) > 120) continue;
          if (checkHit && Math.hypot(pr.x - prop.x, pr.y - prop.y) <= prop.radius + pr.radius) {
            hitProp = true;
            break;
          }
        }
        if (hitProp) break;
      }
      if (hitProp) {
        if (pr.kind === 'player_acid') {
          this.detonateAcidSpit(pr.x, pr.y, undefined, prAlt);
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      // Ground / Sky deck terrain impact check for 3D arcing acid spit
      if (pr.kind === 'player_acid' && pr.z !== undefined) {
        const effSup =
          prLayer === 'surface'
            ? this.getEffectiveSurfaceSupport2D(pr.x, pr.y, prAlt)
            : prSurf;
        const groundZ = Math.max(0, effSup - prSurf);
        if (pr.z <= groundZ) {
          this.detonateAcidSpit(pr.x, pr.y, undefined, effSup);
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
        const dLayer = d.layer ?? 'surface';
        const dAlt = d.altZ2D ?? this.getLayerGroundHeight2D(d.x, d.y, dLayer);
        for (const en of this.enemies) {
          if (en.aiState === 'ko' || (en.layer ?? 'surface') !== dLayer) continue;
          const enAlt = en.altZ2D ?? this.getLayerGroundHeight2D(en.x, en.y, dLayer);
          if (dLayer === 'surface' && Math.abs(enAlt - dAlt) > 120) continue;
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
    const pAlt = p.altZ2D ?? this.getGroundHeight2D(p.x, p.y);
    for (const chunk of this.getActiveLayerChunks()) {
      for (let i = chunk.pickups.length - 1; i >= 0; i--) {
        const pk = chunk.pickups[i];
        if (pk.ttl > 0) {
          pk.ttl -= dt;
          if (pk.ttl <= 0) {
            chunk.pickups.splice(i, 1);
            continue;
          }
        }
        const pkAlt = pk.altZ2D ?? this.getLayerGroundHeight2D(pk.x, pk.y, this.currentLayer);
        if (this.currentLayer === 'surface' && Math.abs(pkAlt - pAlt) > 120) continue;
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
          } else if (pk.kind === 'crystal_shard') {
            const woodGain = pk.woodValue ?? 2;
            const bioGain = pk.biomassValue ?? 12;
            this.wood += woodGain;
            this.awardBiomass(bioGain);
            p.hunger = clamp(p.hunger + pk.hungerRestore, 0, p.maxHunger);
            p.hp = clamp(p.hp + pk.hpRestore * FOOD_HEAL_MULT, 0, p.maxHp);
            this.score += pk.scoreValue;
            this.callbacks.onEvolutionChange?.(this.evolution, this.biomass);
            if (this.score > this.bestScore) {
              this.bestScore = this.score;
              this.saveBestScore(this.bestScore);
            }
            this.audio.playEat();
            this.spawnFloatingText(pk.x, pk.y, `+${bioGain} Bio · +${woodGain} Wood`, '#22d3ee', 1.05, '💎');
          } else {
            const bioGain =
              pk.biomassValue ??
              (pk.kind === 'apex_core'
                ? 75
                : pk.kind === 'nutrient'
                  ? 10
                  : pk.kind === 'fruit'
                    ? 9
                    : pk.kind === 'root_bulb'
                      ? 8
                      : pk.kind === 'grub'
                        ? 7
                        : pk.kind === 'tuber'
                          ? 6
                          : 4);
            p.hunger = clamp(p.hunger + pk.hungerRestore, 0, p.maxHunger);
            p.hp = clamp(p.hp + pk.hpRestore * FOOD_HEAL_MULT, 0, p.maxHp);
            this.score += pk.scoreValue;
            this.awardBiomass(bioGain);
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
    const sheltered = Boolean(this.nest?.sheltered);
    const highVantage = Boolean(this.nest?.highVantage);
    const playerInSky = this.currentLayer === 'surface' && (this.player.skyZone ?? 'surface') !== 'surface';

    if (this.currentLayer === 'surface') {
      if (this.alertLevel >= 75 && this.hunterSquadCooldown <= 0 && !inNest && !sheltered && !highVantage && !playerInSky) {
        this.alertLevel = 30;
        this.hunterSquadCooldown = 28;
        this.spawnEnemyAtRing(440, 'hunter');
        this.spawnEnemyAtRing(470, 'hunter');
        this.spawnEnemyAtRing(420, 'stalker');
        this.spawnFloatingText(this.player.x, this.player.y, 'Hunter Patrol Nearby!', '#fbbf24', 1.15, '🔦', 'alert');
      }

      const hasBoss = this.enemies.some((e) => e.kind === 'boss' && e.aiState !== 'ko');
      const hasUltra = this.enemies.some((e) => e.kind === 'ultra' && e.aiState !== 'ko');
      const anyBossAlive = hasBoss || hasUltra;
      // Once the Prime has fallen, the Ultra is owed a turn before the Prime may return.
      const ultraOwed = !this.ultraSpawned && this.primeKilledAt !== null;
      if (this.bossSpawnTimer <= 0 && !anyBossAlive && !ultraOwed && !inNest && !sheltered && !highVantage && !playerInSky) {
        this.bossSpawnTimer = 115;
        this.audio.playBossAlert();
        this.spawnEnemyAtRing(480, 'boss');
        this.spawnFloatingText(this.player.x, this.player.y, 'APEX DREADGORGON NEARBY!', '#f97316', 1.3, '☠️', 'alert');
      }

      // The Gigantic Ultra: wakes 12 s after the Prime is slain, or on a late timer
      // (once no other boss is standing, and only when the matriarch is exposed).
      if (!this.ultraSpawned && !anyBossAlive && !inNest && !sheltered && !highVantage && !playerInSky) {
        const primeDownLongEnough =
          this.primeKilledAt !== null && this.elapsedSec - this.primeKilledAt >= ULTRA_SPAWN_AFTER_PRIME_SECONDS;
        if (primeDownLongEnough || this.elapsedSec >= ULTRA_SPAWN_LATE_SECONDS) {
          this.ultraSpawned = true;
          this.audio.playBossAlert();
          this.spawnEnemyAtRing(ULTRA_SPAWN_RING, 'ultra');
          this.spawnFloatingText(this.player.x, this.player.y, 'GIGANTIC ULTRA APPROACHING!', '#f43f5e', 1.45, '💀', 'alert');
          this.spawnFloatingText(this.player.x, this.player.y, 'THE ULTRA WAKES', '#e11d48', 1.15, undefined, 'alert');
        }
      }

      // High-altitude patrolling Sky Skimmers & Crag Raptors on nearby canopy plateaus / sky ledges
      this.skyEnemySpawnTimer -= dt;
      if (this.skyEnemySpawnTimer <= 0) {
        const threatNow = calculateThreatLevel(this.elapsedSec, Math.hypot(this.player.x, this.player.y), this.kills);
        this.skyEnemySpawnTimer = Math.max(2.6, 5.4 - threatNow * 0.25);
        const skyCount = this.enemies.filter((e) => e.kind === 'sky_skimmer' || e.kind === 'crag_raptor').length;
        const maxSky = Math.min(6, 3 + threatNow);
        if (skyCount < maxSky) {
          const candidates: Array<{ x: number; y: number; deckZ2D: number }> = [];
          for (const sc of this.activeSkyChunks) {
            for (const plat of sc.platforms) {
              const d = Math.hypot(plat.x - this.player.x, plat.y - this.player.y);
              if (d >= 200 && d <= 920) {
                candidates.push({ x: plat.x, y: plat.y, deckZ2D: plat.deckZ2D });
              }
            }
          }
          if (candidates.length > 0) {
            const pick = candidates[Math.floor(Math.random() * candidates.length)];
            const skyKind: EnemyKind = Math.random() < 0.56 ? 'sky_skimmer' : 'crag_raptor';
            const sx = pick.x + (Math.random() - 0.5) * 60;
            const sy = pick.y + (Math.random() - 0.5) * 60;
            this.spawnEnemyAtRing(0, skyKind, sx, sy, pick.deckZ2D + (skyKind === 'sky_skimmer' ? 24 : 2));
          }
        }
      }
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    const dist = Math.hypot(this.player.x, this.player.y);
    const threat = calculateThreatLevel(this.elapsedSec, dist, this.kills);

    if (this.currentLayer === 'cavern') {
      const cavernCount = this.enemies.filter((e) => (e.layer ?? 'surface') === 'cavern').length;
      const maxCavern = Math.min(12, 5 + threat);
      this.spawnTimer = Math.max(2.0, 4.4 - threat * 0.2);
      if (cavernCount >= maxCavern) return;
      const kind: EnemyKind = Math.random() < 0.62 ? 'cave_stalker' : 'crystal_beetle';
      this.spawnEnemyAtRing(340 + Math.random() * 180, kind);
      return;
    }

    if (playerInSky) return;

    const surfCount = this.enemies.filter(
      (e) =>
        (e.layer ?? 'surface') === 'surface' &&
        e.kind !== 'sky_skimmer' &&
        e.kind !== 'crag_raptor' &&
        e.kind !== 'dodo' &&
        e.kind !== 'researcher'
    ).length;
    const maxEnemies = Math.min(18, 4 + threat * 2);
    this.spawnTimer = Math.max(1.4, 4.2 - threat * 0.25);

    if (surfCount >= maxEnemies) return;

    const r = Math.random();
    let kind: EnemyKind = 'stalker';
    if (threat >= 3 && r > 0.72) kind = 'brute';
    else if (threat >= 2 && r > 0.45) kind = 'spitter';
    else if (threat >= 2 && r > 0.35) kind = 'vine';

    this.spawnEnemyAtRing(400 + Math.random() * 210, kind);
  }

  private spawnEnemyAtRing(
    ringRadius: number,
    kind: EnemyKind,
    overrideX?: number,
    overrideY?: number,
    overrideAltZ?: number
  ): void {
    let a = Math.random() * Math.PI * 2;
    let x = overrideX !== undefined ? overrideX : this.player.x + Math.cos(a) * ringRadius;
    let y = overrideY !== undefined ? overrideY : this.player.y + Math.sin(a) * ringRadius;
    if (this.currentLayer === 'cavern' && overrideX === undefined) {
      for (let attempt = 0; attempt < 10; attempt++) {
        const candA = a + attempt * 0.63;
        const cx = this.player.x + Math.cos(candA) * ringRadius;
        const cy = this.player.y + Math.sin(candA) * ringRadius;
        if (sampleCavernField(cx, cy, this.seed, this.caveEntrances).openness > 0.22) {
          x = cx;
          y = cy;
          a = candA;
          break;
        }
      }
    }
    if (this.nest && (this.nest.layer ?? 'surface') === this.currentLayer) {
      const nestZ = this.nest.altZ2D ?? this.getLayerGroundHeight2D(this.nest.x, this.nest.y, this.currentLayer);
      const spZ = overrideAltZ ?? this.getLayerGroundHeight2D(x, y, this.currentLayer);
      if (Math.abs(nestZ - spZ) < 120) {
        const dN = Math.hypot(x - this.nest.x, y - this.nest.y);
        if (dN < this.nest.radius + 95) {
          x = this.nest.x + Math.cos(a) * (this.nest.radius + 125);
          y = this.nest.y + Math.sin(a) * (this.nest.radius + 125);
        }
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
    } else if (kind === 'ultra') {
      // Three times the matriarch's maximum health at the moment she wakes.
      hp = Math.round(this.player.maxHp * ULTRA_HEALTH_MULT);
      speed = 84;
      damage = 42;
      radius = 82;
      armor = 0.55;
      aiState = 'approach';
    } else if (kind === 'vine') {
      hp = 54 * scale;
      speed = 0;
      damage = 11;
      radius = 20;
      aiState = 'patrol';
    } else if (kind === 'cave_stalker') {
      hp = 64 * scale;
      speed = 215 + Math.min(45, threat * 4);
      damage = 15;
      radius = 17;
      aiState = 'approach';
    } else if (kind === 'crystal_beetle') {
      hp = 125 * scale;
      speed = 122 + Math.min(28, threat * 3);
      damage = 22;
      radius = 23;
      armor = 0.52;
      aiState = 'approach';
    } else if (kind === 'sky_skimmer') {
      hp = 58 * scale;
      speed = 245 + Math.min(38, threat * 4);
      damage = 14;
      radius = 17;
      aiState = 'kite';
    } else if (kind === 'crag_raptor') {
      hp = 82 * scale;
      speed = 218 + Math.min(35, threat * 4);
      damage = 18;
      radius = 19;
      armor = 0.15;
      aiState = 'approach';
    } else if (kind === 'dodo') {
      hp = 34;
      speed = 140;
      damage = 0;
      radius = 14;
      aiState = 'patrol';
    } else if (kind === 'researcher') {
      hp = 46;
      speed = 128;
      damage = 0;
      radius = 15;
      aiState = 'patrol';
    } else if (kind === 'camper') {
      hp = 42;
      speed = 128;
      damage = 0;
      radius = 15;
      aiState = 'patrol';
    } else if (kind === 'vlogger') {
      hp = 40;
      speed = 132;
      damage = 0;
      radius = 15;
      aiState = 'patrol';
    } else if (kind === 'adventurer') {
      hp = 62;
      speed = 138;
      damage = ADVENTURER_SHOT_DAMAGE;
      radius = 17;
      armor = 0.12;
      aiState = 'hunt';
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
      aggroState: kind === 'ultra' ? 'combat' : kind === 'dodo' || kind === 'researcher' || isCampHumanKind(kind) ? 'patrol' : Math.random() < 0.35 ? 'idle' : 'patrol',
      homeX: x,
      homeY: y,
      patrolTargetX: x + Math.cos(patrolA) * patrolD,
      patrolTargetY: y + Math.sin(patrolA) * patrolD,
      territoryRadius: kind === 'ultra' ? 900 : kind === 'boss' ? 580 : kind === 'dodo' || kind === 'researcher' || isCampHumanKind(kind) ? 240 : 450,
      aggroSightRadius:
        kind === 'dodo' || kind === 'researcher' || isCampHumanKind(kind)
          ? 140
          : kind === 'boss'
            ? 320
          : kind === 'ultra'
            ? 420
          : kind === 'hunter'
            ? 280
            : kind === 'crag_raptor'
              ? 260
              : kind === 'sky_skimmer'
                ? 245
                : kind === 'spitter'
                  ? 255
                  : kind === 'cave_stalker'
                    ? 115
                    : 220,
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
      layer: this.currentLayer,
      altZ2D: overrideAltZ,
      homeAltZ: overrideAltZ,
    });
  }

  private spawnAmbientLeaf(dt: number): void {
    this.ambientTimer -= dt;
    if (this.ambientTimer > 0) return;
    this.ambientTimer = 0.16;
    const x = this.player.x + (Math.random() - 0.5) * 620;
    const y = this.player.y + (Math.random() - 0.5) * 620;
    if (this.currentLayer === 'cavern') {
      const biome = this.getPlayerBiomeId();
      const isThermal = biome === 'thermal_abyss';
      this.spawnParticle({
        x,
        y,
        z: 10 + Math.random() * 90,
        vx: (Math.random() - 0.5) * 24,
        vy: (Math.random() - 0.5) * 24,
        vz: isThermal ? 32 + Math.random() * 28 : 12 + Math.random() * 14,
        size: isThermal ? 2.8 : 3.2,
        color: isThermal
          ? Math.random() < 0.5
            ? '#fb923c'
            : '#fde047'
          : Math.random() < 0.5
            ? '#22d3ee'
            : '#5eead4',
        alpha: 0.65,
        maxLife: 2.2,
        gravity: 0,
        kind: 'circle',
      });
      return;
    }

    const pAlt = this.player.altZ2D ?? this.getGroundHeight2D(this.player.x, this.player.y);
    const pSurf = this.getLayerGroundHeight2D(this.player.x, this.player.y, 'surface');
    const elevBase = Math.max(0, pAlt - pSurf);
    const inSky = (this.player.skyZone ?? 'surface') !== 'surface';

    if (inSky && Math.random() < 0.72) {
      const windVx = this.windGustActive ? this.windGustDirX * 260 : 125 + Math.random() * 95;
      const windVy = this.windGustActive ? this.windGustDirY * 260 : 35 + Math.random() * 55;
      this.spawnParticle({
        x,
        y,
        z: elevBase + 15 + Math.random() * 95,
        vx: windVx,
        vy: windVy,
        vz: (Math.random() - 0.5) * 18,
        size: this.windGustActive ? 3.2 : 2.6,
        color: this.activeWeatherVisual === 'acid_rain' ? '#bef264' : '#e0f2fe',
        alpha: 0.62,
        maxLife: 0.9,
        gravity: 0,
        kind: 'circle',
      });
      return;
    }

    const isRain = this.activeWeatherVisual === 'acid_rain' && Math.random() < 0.7;
    this.spawnParticle({
      x,
      y,
      z: elevBase + (isRain ? 180 : 85),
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

    if (this.currentLayer === 'surface' && (this.player.skyZone ?? 'surface') !== 'surface') {
      if (this.windGustActive) {
        this.windGustTimer -= dt;
        if (this.windGustTimer <= 0) {
          this.windGustActive = false;
          this.windGustCooldown = 9 + Math.random() * 7;
        }
      } else {
        this.windGustCooldown -= dt;
        if (this.windGustCooldown <= 0) {
          this.windGustActive = true;
          this.windGustTimer = 4.2 + Math.random() * 2.5;
          const ga = Math.random() * Math.PI * 2;
          this.windGustDirX = Math.cos(ga);
          this.windGustDirY = Math.sin(ga);
        }
      }
    } else {
      this.windGustActive = false;
    }
  }

  private triggerGameOver(): void {
    this.audio.playGameOver();
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.saveBestScore(this.bestScore);
    }
    this.setPhase('gameover', this.buildRunSummary('death'));
  }

  private emitOverlay(): void {
    if (!this.callbacks.onOverlayUpdate) return;
    const p = this.player;
    const projected: ProjectedFloatText[] = [];

    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      const gh = this.getGroundHeight2D(ft.x, ft.y);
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
    const biomeId = this.getPlayerBiomeId();
    const weatherMods = getWeatherModifiers(this.activeWeatherVisual, this.weatherIntensity);
    const broodStats = computeBroodStats(this.evolution);
    const matStats = computeMatriarchStats(this.evolution, this.appearance);
    const ultraEnemy = this.enemies.find((e) => e.kind === 'ultra' && e.aiState !== 'ko');
    const bossEnemy = ultraEnemy ?? this.enemies.find((e) => e.kind === 'boss' && e.aiState !== 'ko');
    const droneCount = this.hatchlings.filter((h) => h.variant === 'drone').length;
    const nearby = this.findNearbyCaveEntrance();
    const inCavern = this.currentLayer === 'cavern';
    const skyZone = inCavern ? 'surface' : (p.skyZone ?? 'surface');
    const surfZ = this.getLayerGroundHeight2D(p.x, p.y, this.currentLayer);
    const altitudeMeters = Math.max(0, Math.round(((p.altZ2D ?? surfZ) - surfZ) * WORLD_SCALE));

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
      weatherKind: inCavern ? 'clear' : this.weatherIntensity > 0.08 ? this.activeWeatherVisual : 'clear',
      weatherLabel: inCavern
        ? getSubterraneanWeatherLabel(biomeId)
        : skyZone !== 'surface'
          ? getSkyWeatherLabel(
              this.activeWeatherVisual,
              this.weatherIntensity,
              this.windGustActive,
              Boolean(p.inOverhang)
            )
          : this.weatherIntensity > 0.08
            ? weatherMods.label
            : 'Clear',
      threatLevel: calculateThreatLevel(this.elapsedSec, dist, this.kills),
      hatchlingCount: this.hatchlings.length,
      droneCount,
      eggCount: this.eggs.length,
      maxBrood: broodStats.maxBrood,
      unlimitedBrood: false,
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
      eggReady: p.eggLayTimer <= 0 && canLayBroodEgg(p.hunger, this.eggs.length, this.hatchlings.length, p.eggCooldown, broodStats.maxBrood, EGG_HUNGER_COST),
      droneEggReady: p.eggLayTimer <= 0 && canLayBroodEgg(p.hunger, this.eggs.length, this.hatchlings.length, p.eggCooldown, broodStats.maxBrood, DRONE_EGG_HUNGER_COST),
      eggCooldownRatio:
        1 -
        clamp(
          p.eggCooldown /
            ((this.appearance.abdomen.birthingSacEnabled ? SAC_BIRTH_DURATION : EGG_LAY_DURATION) + 0.45),
          0,
          1
        ),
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
            layer: this.nest.layer,
            sheltered: this.nest.sheltered,
            highVantage: this.nest.highVantage,
            altZ2D: this.nest.altZ2D,
          }
        : null,
      boss: bossEnemy
        ? {
            name: bossEnemy.kind === 'ultra' ? 'GIGANTIC ULTRA' : 'Apex Dreadgorgon',
            hp: Math.max(0, Math.round(bossEnemy.hp)),
            maxHp: bossEnemy.maxHp,
          }
        : null,
      liveStream: this.liveStreamState
        ? {
            status: this.liveStreamState.status,
            viewers: Math.max(0, Math.round(this.liveStreamState.viewers)),
            peak: Math.max(0, Math.round(this.liveStreamState.peak)),
            cameras: this.liveStreamState.status === 'live' ? this.liveStreamState.cameras : 0,
            title: this.liveStreamState.title,
            chat: this.liveStreamState.chat.slice(-4),
            clipOut: this.liveStreamState.clipOut,
          }
        : null,
      starving: p.hunger <= 0.1,
      regenPerSec: this.regenerating ? Math.round(this.regenPerSec * 10) / 10 : 0,
      muted: this.audio.isMuted(),
      viewMode: this.viewMode,
      thirdPersonZoom: this.thirdPersonZoomTarget,
      pointerLocked: this.pointerLocked,
      layer: this.currentLayer,
      shelteredNest: Boolean(this.nest?.sheltered),
      highVantageNest: Boolean(this.nest?.highVantage),
      nearbySinkholeName: nearby ? nearby.entrance.name : null,
      nearbySinkholeDist: nearby ? Math.round(nearby.dist) : null,
      inTunnel: this.tunnelTransition !== null,
      echoPulseActive: this.echoPulseTimer > 0,
      altitudeMeters,
      skyZone,
      inUpdraft: Boolean(p.inUpdraft),
      inOverhang: Boolean(p.inOverhang),
      isGliding: Boolean(p.isGliding),
      hasWings: this.hasWingsActive(),
      wingFlapReady: this.wingFlapCooldown <= 0,
      airborne: !p.onGround,
      birthingSacEnabled: this.appearance.abdomen.birthingSacEnabled,
      sacTransferStage:
        p.eggLayTimer > 0
          ? p.sacTransferStage ?? 'idle'
          : this.sacBirthFlashTimer > 0
            ? 'birthing'
            : 'idle',
      sacTransferProgress:
        p.eggLayTimer > 0
          ? p.sacTransferProgress ?? 0
          : this.sacBirthFlashTimer > 0
            ? 1 - this.sacBirthFlashTimer / 0.55
            : 0,
      sacTransferMode:
        p.eggLayTimer > 0
          ? p.sacTransferMode ?? p.eggLayMode
          : this.sacBirthFlashTimer > 0
            ? this.sacBirthFlashMode
            : null,
      sacTransferElapsedSec: p.eggLayTimer > 0 ? Math.max(0, p.eggLayDuration - p.eggLayTimer) : 0,
      sacTransferDurationSec: p.eggLayTimer > 0 ? p.eggLayDuration : 0,
      quests: questChainViews(this.questLog),
      questBanner: this.questBanner,
      questsCompleted: questCompletion(this.questLog).completed,
      questsTotal: QUEST_TOTAL,
      biomesDiscovered: this.biomesDiscovered,
      biomeTotal: BIOME_TOTAL,
      affinity: this.evolution.affinity,
      lifeStage: this.lifeStage,
      stageName: getLifeStageDef(this.lifeStage).name,
      stageProgress: this.biomassEarned,
      stageNextAt: stageProgress(this.biomassEarned, this.lifeStage).next,
      stageRatio: stageProgress(this.biomassEarned, this.lifeStage).ratio,
      eggHatchRatio:
        this.lifeStage === 'egg' ? clamp(1 - this.eggHatchTimer / EGG_HATCH_SECONDS, 0, 1) : 1,
      lifeChoice: this.buildLifeChoiceView(),
      lifeForm: this.currentForm()?.name ?? null,
      lineage: this.evolution.lineage,
      nearbyLogId: this.nearbyLogProp?.logId ?? null,
      nearbyLogTitle: this.nearbyLogProp?.logId
        ? getArchiveEntry(this.nearbyLogProp.logId)?.title ?? null
        : null,
      archiveRead: this.archiveRead,
      archiveTotal: ARCHIVE_ENTRIES.length,
      latched: this.latchTarget !== null,
      latchPrompt: this.latchTarget ? null : this.latchPromptKind,
      latchKind: this.latchTarget ? this.latchTarget.kind : null,
      gestationRatio:
        this.latchTarget?.kind === 'enemy'
          ? clamp(this.gestationTimer / GESTATION_SECONDS, 0, 1)
          : 0,
      cocoonRatio:
        this.lifeStage === 'cocoon' ? clamp(1 - this.cocoonTimer / COCOON_SECONDS, 0, 1) : 0,
    });
  }

  private sync3DSceneEntities(): void {
    const activeChunks = this.getActiveLayerChunks();
    const seenEchoTargets = new Set<number>();

    // 1. Props (Surface Biome Props & Subterranean Formations)
    const seenProps = new Set<number>();
    for (const chunk of activeChunks) {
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
          const propYm = prop.altZ2D !== undefined ? prop.altZ2D * WORLD_SCALE : this.getGroundHeightMeters(prop.x, prop.y);
          entry.group.position.set(
            prop.x * WORLD_SCALE,
            propYm,
            prop.y * WORLD_SCALE
          );
          entry.group.rotation.y = prop.rotation;
          this.scene.add(entry.group);
          this.propMeshes.set(prop.id, entry);
        } else {
          entry.group.position.y =
            prop.altZ2D !== undefined ? prop.altZ2D * WORLD_SCALE : this.getGroundHeightMeters(prop.x, prop.y);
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
        } else if ((prop.echoHighlightTimer ?? 0) > 0 && !entry.treeHandle) {
          const pulse = 0.45 + 0.35 * Math.sin(this.time * 7);
          entry.group.traverse((child) => {
            const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
            if (mat && mat.emissive) {
              mat.emissive.set('#22d3ee');
              mat.emissiveIntensity = pulse;
            }
          });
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

    // 2. Pickups (active layer) + Echo Sonar Beacons
    const seenPickups = new Set<number>();
    for (const chunk of activeChunks) {
      for (const pk of chunk.pickups) {
        seenPickups.add(pk.id);
        let mesh = this.pickupMeshes.get(pk.id);
        if (!mesh) {
          mesh = buildPickup3D(pk.kind);
          this.scene.add(mesh);
          this.pickupMeshes.set(pk.id, mesh);
        }
        const bob = pk.kind === 'wood' ? 0.05 : 0.08 + Math.sin(this.time * 3 + pk.bobPhase) * 0.12;
        const py = pk.altZ2D !== undefined ? pk.altZ2D * WORLD_SCALE : this.getGroundHeightMeters(pk.x, pk.y);
        mesh.position.set(pk.x * WORLD_SCALE, py + bob, pk.y * WORLD_SCALE);
        if (pk.kind !== 'wood') mesh.rotation.y = this.time * 1.3 + pk.bobPhase;

        if ((pk.echoHighlightTimer ?? 0) > 0) {
          const beaconKey = 100000 + pk.id;
          seenEchoTargets.add(beaconKey);
          let b = this.echoBeacons.get(beaconKey);
          if (!b) {
            b = new THREE.Mesh(
              this.echoBeaconGeo,
              new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.75, side: THREE.DoubleSide })
            );
            this.scene.add(b);
            this.echoBeacons.set(beaconKey, b);
          }
          const pulse = 1 + 0.35 * Math.sin(this.time * 8 + pk.id);
          b.scale.setScalar(pulse);
          b.position.set(pk.x * WORLD_SCALE, py + 0.18, pk.y * WORLD_SCALE);
          (b.material as THREE.MeshBasicMaterial).opacity = clamp((pk.echoHighlightTimer ?? 0) / 1.5, 0.25, 0.85);
        }
      }
    }
    for (const [id, g] of this.pickupMeshes.entries()) {
      if (!seenPickups.has(id)) {
        this.scene.remove(g);
        disposeObject3D(g);
        this.pickupMeshes.delete(id);
      }
    }

    // 3. Burrow Nest & Preview Ring (filtered by active layer)
    const nestOnLayer = this.nest && (this.nest.layer ?? 'surface') === this.currentLayer;
    if (nestOnLayer && this.nest) {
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
        const nestYm =
          this.nest.altZ2D !== undefined
            ? this.nest.altZ2D * WORLD_SCALE
            : this.getGroundHeightMeters(this.nest.x, this.nest.y);
        handle.root.position.set(
          this.nest.x * WORLD_SCALE,
          nestYm,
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
      const prevYm =
        this.nestPreview.altZ2D !== undefined
          ? this.nestPreview.altZ2D * WORLD_SCALE
          : this.getGroundHeightMeters(this.nestPreview.x, this.nestPreview.y);
      this.nestPreviewVisual.root.position.set(
        this.nestPreview.x * WORLD_SCALE,
        prevYm,
        this.nestPreview.y * WORLD_SCALE
      );
      this.nestPreviewVisual.updateColor(this.nestPreview.suitability, this.nestPreview.valid, this.time);
    } else if (this.nestPreviewVisual) {
      this.nestPreviewVisual.root.visible = false;
    }

    // 4. Eggs, Hatching Shell Bursts & Allies (active layer)
    const seenEggs = new Set<number>();
    for (const egg of this.eggs) {
      if ((egg.layer ?? 'surface') !== this.currentLayer) continue;
      seenEggs.add(egg.id);
      let handle = this.eggMeshes.get(egg.id);
      if (!handle) {
        handle = buildEgg3D(egg.variant ?? 'skirmisher', this.textures);
        this.scene.add(handle.root);
        this.eggMeshes.set(egg.id, handle);
      }
      handle.animate({
        time: this.time,
        age: egg.age,
        hatchProgress: clamp(egg.age / Math.max(0.01, egg.hatchTime), 0, 1),
        pulsePhase: egg.pulsePhase,
        isLiveNewborn: Boolean(egg.fromBirthingSac),
      });
      const eggYm =
        egg.altZ2D !== undefined
          ? egg.altZ2D * WORLD_SCALE
          : this.raycastTerrainHeightMeters(egg.x * WORLD_SCALE, egg.y * WORLD_SCALE);
      handle.root.position.set(egg.x * WORLD_SCALE, eggYm, egg.y * WORLD_SCALE);
    }
    for (const [id, handle] of this.eggMeshes.entries()) {
      if (!seenEggs.has(id)) {
        this.scene.remove(handle.root);
        handle.dispose();
        this.eggMeshes.delete(id);
      }
    }

    for (const burst of this.hatchedEggBursts) {
      burst.handle.root.visible = burst.layer === this.currentLayer;
      if (!burst.handle.root.visible) continue;
      burst.handle.animate({
        time: this.time,
        age: 1.0,
        hatchProgress: 1.0,
        burstProgress: clamp(1 - burst.timer / Math.max(0.01, burst.maxTimer), 0, 1),
        pulsePhase: burst.pulsePhase,
      });
      const burstYm =
        burst.altZ2D !== undefined
          ? burst.altZ2D * WORLD_SCALE
          : this.raycastTerrainHeightMeters(burst.x * WORLD_SCALE, burst.y * WORLD_SCALE);
      burst.handle.root.position.set(burst.x * WORLD_SCALE, burstYm, burst.y * WORLD_SCALE);
    }

    const seenAllies = new Set<number>();
    for (const h of this.hatchlings) {
      if ((h.layer ?? 'surface') !== this.currentLayer) continue;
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
      if (h.variant === 'drone') {
        const groundH = this.getGroundHeightMeters(h.x, h.y);
        const elevOffset = (h.elev ?? 42) * WORLD_SCALE;
        entry.group.position.set(h.x * WORLD_SCALE, groundH + elevOffset, h.y * WORLD_SCALE);
      } else {
        const allyY = h.altZ2D !== undefined ? h.altZ2D * WORLD_SCALE : this.getGroundHeightMeters(h.x, h.y);
        entry.group.position.set(h.x * WORLD_SCALE, allyY + Math.abs(Math.sin(h.gaitPhase)) * 0.08, h.y * WORLD_SCALE);
      }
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

    // 5. Enemies (active layer) + Echo Beacons
    const seenEnemies = new Set<number>();
    for (const en of this.enemies) {
      if ((en.layer ?? 'surface') !== this.currentLayer) continue;
      seenEnemies.add(en.id);
      let rig = this.enemyMeshes.get(en.id);
      if (!rig) {
        rig = buildEnemy3D(en.kind, en.radius * WORLD_SCALE, this.textures);
        this.scene.add(rig.root);
        this.enemyMeshes.set(en.id, rig);
      }
      const ey = en.altZ2D !== undefined ? en.altZ2D * WORLD_SCALE : this.getGroundHeightMeters(en.x, en.y);
      rig.root.position.set(en.x * WORLD_SCALE, ey, en.y * WORLD_SCALE);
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

      if ((en.echoHighlightTimer ?? 0) > 0 && en.aiState !== 'ko') {
        const beaconKey = 200000 + en.id;
        seenEchoTargets.add(beaconKey);
        let b = this.echoBeacons.get(beaconKey);
        if (!b) {
          b = new THREE.Mesh(
            this.echoBeaconGeo,
            new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.85, side: THREE.DoubleSide })
          );
          this.scene.add(b);
          this.echoBeacons.set(beaconKey, b);
        }
        b.scale.setScalar(1.3 + 0.35 * Math.sin(this.time * 9 + en.id));
        b.position.set(en.x * WORLD_SCALE, ey + 0.18, en.y * WORLD_SCALE);
        (b.material as THREE.MeshBasicMaterial).opacity = clamp((en.echoHighlightTimer ?? 0) / 1.5, 0.3, 0.9);
      }
    }
    for (const [id, rig] of this.enemyMeshes.entries()) {
      if (!seenEnemies.has(id)) {
        this.scene.remove(rig.root);
        rig.dispose();
        this.enemyMeshes.delete(id);
      }
    }

    if (this.currentLayer === 'cavern' && this.echoPulseTimer > 0) {
      for (let ei = 0; ei < this.caveEntrances.length; ei++) {
        const ent = this.caveEntrances[ei];
        if (Math.hypot(ent.cavernX - this.player.x, ent.cavernY - this.player.y) <= 1150) {
          const beaconKey = 300000 + ei;
          seenEchoTargets.add(beaconKey);
          let b = this.echoBeacons.get(beaconKey);
          if (!b) {
            b = new THREE.Mesh(
              this.echoBeaconGeo,
              new THREE.MeshBasicMaterial({ color: '#67e8f9', transparent: true, opacity: 0.9, side: THREE.DoubleSide })
            );
            this.scene.add(b);
            this.echoBeacons.set(beaconKey, b);
          }
          const ey = this.getGroundHeightMeters(ent.cavernX, ent.cavernY, 'cavern');
          b.scale.setScalar(2.6 + 0.4 * Math.sin(this.time * 7 + ei));
          b.position.set(ent.cavernX * WORLD_SCALE, ey + 0.22, ent.cavernY * WORLD_SCALE);
          (b.material as THREE.MeshBasicMaterial).opacity = clamp(this.echoPulseTimer / 1.2, 0.35, 0.9);
        }
      }
    }
    for (const [key, m] of this.echoBeacons.entries()) {
      if (!seenEchoTargets.has(key)) {
        this.scene.remove(m);
        (m.material as THREE.Material).dispose();
        this.echoBeacons.delete(key);
      }
    }

    // 6. Projectiles (active layer)
    const seenProj = new Set<number>();
    for (const pr of this.projectiles) {
      if ((pr.layer ?? 'surface') !== this.currentLayer) continue;
      seenProj.add(pr.id);
      let m = this.projectileMeshes.get(pr.id);
      if (!m) {
        const col =
          pr.kind === 'player_acid'
            ? '#a3e635'
            : pr.kind === 'hatchling_acid'
              ? '#67e8f9'
              : pr.kind === 'mortar'
                ? '#a78bfa'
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
          : (pr.altZ2D !== undefined ? pr.altZ2D * WORLD_SCALE : this.getGroundHeightMeters(pr.x, pr.y)) + 0.9;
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

    // 7. Scorch / Acid Surface Decals (active layer, aligned to terrain/cavern slope or plateau deck)
    const seenDecals = new Set<number>();
    for (const d of this.scorchDecals) {
      if ((d.layer ?? 'surface') !== this.currentLayer) continue;
      seenDecals.add(d.id);
      let m = this.decalMeshes.get(d.id);
      if (!m) {
        const sizeM = d.radius * WORLD_SCALE * 2.3;
        const geo = new THREE.PlaneGeometry(sizeM, sizeM);
        geo.rotateX(-Math.PI * 0.5);
        const mat = new THREE.MeshBasicMaterial({
          color: d.kind === 'acid' ? '#a3e635' : '#fb923c',
          map: this.textures.glowSprite,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        m = new THREE.Mesh(geo, mat);
        const dSurfM = this.getGroundHeightMeters(d.x, d.y);
        const decalY = d.altZ2D !== undefined && d.altZ2D * WORLD_SCALE > dSurfM + 1.5
          ? d.altZ2D * WORLD_SCALE + 0.05
          : dSurfM + 0.04;
        if (d.altZ2D !== undefined && d.altZ2D * WORLD_SCALE > dSurfM + 1.5) {
          m.quaternion.identity();
        } else {
          const eps = 10;
          const hL = this.getGroundHeightMeters(d.x - eps, d.y);
          const hR = this.getGroundHeightMeters(d.x + eps, d.y);
          const hU = this.getGroundHeightMeters(d.x, d.y - eps);
          const hD = this.getGroundHeightMeters(d.x, d.y + eps);
          _decalNorm.set(hL - hR, 2 * eps * WORLD_SCALE, hU - hD).normalize();
          m.quaternion.setFromUnitVectors(_upAxis, _decalNorm);
        }
        m.position.set(d.x * WORLD_SCALE, decalY, d.y * WORLD_SCALE);
        this.scene.add(m);
        this.decalMeshes.set(d.id, m);
      }
      (m.material as THREE.MeshBasicMaterial).opacity = 0.55 * clamp(d.life / d.maxLife, 0, 1);
    }
    for (const [id, m] of this.decalMeshes.entries()) {
      if (!seenDecals.has(id)) {
        this.scene.remove(m);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        this.decalMeshes.delete(id);
      }
    }

    // 8. Expanding Ground / Sky 3D Acoustic Ripple Rings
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
      const rpY = rp.altZ2D !== undefined ? rp.altZ2D * WORLD_SCALE : this.getGroundHeightMeters(rp.x, rp.y);
      slot.mesh.position.set(rp.x * WORLD_SCALE, rpY + 0.14, rp.y * WORLD_SCALE);
      slot.mat.color.set(rp.color);
      slot.mat.opacity = clamp((rp.life / Math.max(0.01, rp.maxLife)) * 0.72, 0, 0.78);
    }

    // 9. Instanced 3D Particles
    let activeCount = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      const gh = this.getGroundHeightMeters(pt.x, pt.y);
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
      const pGround = this.raycastTerrainHeightMeters(this.player.x * WORLD_SCALE, this.player.y * WORLD_SCALE);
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

    if (!this.tunnelTransition) {
      this.caveBlend = lerp(this.caveBlend, this.currentLayer === 'cavern' ? 1 : 0, Math.min(1, this.lastRenderDt * 6));
    }

    const pSurfZ2D = this.getLayerGroundHeight2D(p.x, p.y, this.currentLayer);
    const pRelAlt2D = this.currentLayer === 'surface' ? Math.max(0, (p.altZ2D ?? pSurfZ2D) - pSurfZ2D) : 0;
    const targetSkyBlend = clamp((pRelAlt2D - 45) / 230, 0, 1);
    this.skyBlend = lerp(this.skyBlend, targetSkyBlend, Math.min(1, this.lastRenderDt * 4.5));

    // Update sky/fog per biome + surface/cavern/sky transition
    const biome: BiomeId = this.getPlayerBiomeId();
    const targetBg =
      biome === 'thermal_abyss'
        ? '#150809'
        : biome === 'cavern'
          ? '#050911'
          : biome === 'sky_ledges'
            ? '#4f8ec2'
            : biome === 'high_canopy'
              ? '#2d6385'
              : biome === 'glacier'
                ? '#122936'
                : biome === 'caldera'
                  ? '#241414'
                  : biome === 'ruins'
                    ? '#16241f'
                    : '#0f231a';
    _bgColor.set(targetBg);
    (this.scene.background as THREE.Color).lerp(_bgColor, 0.08);
    this.fog.color.copy(this.scene.background as THREE.Color);
    const baseDensity =
      this.currentLayer === 'cavern'
        ? biome === 'thermal_abyss'
          ? 0.024
          : 0.027
        : biome === 'sky_ledges'
          ? 0.0068
          : biome === 'high_canopy'
            ? 0.0085
            : biome === 'glacier'
              ? 0.015
              : 0.013;
    const weatherFogBoost =
      this.currentLayer === 'cavern'
        ? 0
        : this.activeWeatherVisual === 'dense_fog'
          ? 0.022 * this.weatherIntensity
          : this.activeWeatherVisual === 'acid_rain'
            ? 0.008 * this.weatherIntensity
            : 0;
    this.fog.density = baseDensity + weatherFogBoost;

    // Brighten high-altitude sunlight, dim underground & shift ambient bounce
    const surfaceSun = lerp(1.9, 2.55, this.skyBlend);
    this.sunLight.intensity = lerp(surfaceSun, 0.04, this.caveBlend);
    this.sunLight.castShadow = !this.isSoftwareGl && this.caveBlend < 0.5;
    const surfaceHemi = lerp(0.85, 1.18, this.skyBlend);
    this.hemiLight.intensity = lerp(surfaceHemi, 0.24, this.caveBlend);
    this.hemiLight.color.lerpColors(_surfHemiSky, _skyHemiSky, this.skyBlend);
    this.hemiLight.color.lerp(_cavernHemiSky, this.caveBlend);
    this.hemiLight.groundColor.lerpColors(_surfHemiGround, _skyHemiGround, this.skyBlend);
    this.hemiLight.groundColor.lerp(_cavernHemiGround, this.caveBlend);
    this.rimLight.intensity = lerp(lerp(0.72, 0.96, this.skyBlend), 0.22, this.caveBlend);

    // Update drifting high-altitude 3D cloud banks & animate sky thermal updraft rings
    if (this.cloudBank && this.currentLayer === 'surface') {
      const stormFactor =
        this.activeWeatherVisual === 'acid_rain' || this.activeWeatherVisual === 'dense_fog'
          ? this.weatherIntensity
          : 0;
      this.cloudBank.update(pxM, pzM, this.time, this.skyBlend, stormFactor);
    }
    if (this.currentLayer === 'surface') {
      for (const skyG of this.skyChunkGroups.values()) {
        const rings = skyG.userData.updraftRings as THREE.Mesh[] | undefined;
        if (!rings) continue;
        for (let ri = 0; ri < rings.length; ri++) {
          const ring = rings[ri];
          const baseY = (ring.userData.baseY as number) ?? 0;
          const riseH = (ring.userData.riseH as number) ?? 10;
          const phase = (ring.userData.phase as number) ?? 0;
          const tLoop = ((this.time * 0.48 + phase) % 1 + 1) % 1;
          ring.position.y = baseY + tLoop * riseH;
          ring.rotation.z = this.time * 1.6 + phase * 6;
          const s = 0.85 + Math.sin(tLoop * Math.PI) * 0.35;
          ring.scale.setScalar(s);
        }
      }
    }

    // Update drifting atmospheric spores / embers / sky motes around player
    const sporeTargetColor =
      biome === 'sky_ledges' || biome === 'high_canopy'
        ? '#e0f2fe'
        : biome === 'caldera' || biome === 'thermal_abyss'
          ? '#fb923c'
          : biome === 'cavern'
            ? '#22d3ee'
            : biome === 'glacier'
              ? '#bae6fd'
              : biome === 'ruins'
                ? '#6ee7b7'
                : '#d9f99d';
    _tmpColor.set(sporeTargetColor);
    this.sporeMat.color.lerp(_tmpColor, 0.06);
    const posAttr = this.sporePoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < SPORE_COUNT; i++) {
      const sx = this.sporeSeeds[i * 3];
      const sy = this.sporeSeeds[i * 3 + 1];
      const sz = this.sporeSeeds[i * 3 + 2];
      const driftX = pxM + sx + Math.sin(this.time * 0.45 + i * 0.7) * 1.6;
      const driftZ = pzM + sz + Math.cos(this.time * 0.38 + i * 1.1) * 1.6;
      const baseH =
        this.skyBlend > 0.25
          ? pGroundM + pElevM - 2.2
          : this.getGroundHeightMeters(driftX / WORLD_SCALE, driftZ / WORLD_SCALE);
      const driftY = baseH + ((sy + this.time * (biome === 'caldera' || biome === 'thermal_abyss' ? 0.75 : 0.22)) % 6.8);
      posAttr.setXYZ(i, driftX, driftY, driftZ);
    }
    posAttr.needsUpdate = true;

    // Update multi-layer PBR surface terrain shader uniforms
    this.terrainUniforms.uTime.value = this.time;
    const baseWetness = biome === 'glacier' ? 0.12 : biome === 'caldera' ? 0.14 : 0.34;
    const rainWetness = this.activeWeatherVisual === 'acid_rain' && this.currentLayer === 'surface' ? 0.65 * this.weatherIntensity : 0;
    const targetWetness = clamp(baseWetness + rainWetness, 0.1, 0.96);
    this.terrainUniforms.uWetness.value = THREE.MathUtils.damp(
      this.terrainUniforms.uWetness.value,
      targetWetness,
      3.5,
      this.lastRenderDt
    );

    const hotspots = this.terrainUniforms.uHotspots.value;
    let hIdx = 0;
    if (this.nest && (this.nest.layer ?? 'surface') === 'surface' && hIdx < TERRAIN_HOTSPOT_COUNT) {
      hotspots[hIdx++].set(
        this.nest.vent.x * WORLD_SCALE,
        this.nest.vent.y * WORLD_SCALE,
        (this.nest.vent.radius + 32) * WORLD_SCALE,
        1.05
      );
    }
    for (let i = this.scorchDecals.length - 1; i >= 0 && hIdx < TERRAIN_HOTSPOT_COUNT; i--) {
      const d = this.scorchDecals[i];
      if ((d.layer ?? 'surface') !== 'surface') continue;
      const lifeRatio = clamp(d.life / Math.max(0.1, d.maxLife), 0, 1);
      hotspots[hIdx++].set(
        d.x * WORLD_SCALE,
        d.y * WORLD_SCALE,
        d.radius * WORLD_SCALE * 1.55,
        (d.kind === 'acid' ? -1.05 : 1.05) * (0.35 + 0.65 * lifeRatio)
      );
    }
    for (let c = 0; c < this.activeChunks.length && hIdx < TERRAIN_HOTSPOT_COUNT; c++) {
      const props = this.activeChunks[c].props;
      for (let i = 0; i < props.length && hIdx < TERRAIN_HOTSPOT_COUNT; i++) {
        const pr = props[i];
        if (pr.kind === 'tree' && (pr.burningTimer ?? 0) > 0) {
          hotspots[hIdx++].set(pr.x * WORLD_SCALE, pr.y * WORLD_SCALE, (pr.radius + 45) * WORLD_SCALE, 0.95);
        } else if (pr.kind === 'acid_pool') {
          hotspots[hIdx++].set(pr.x * WORLD_SCALE, pr.y * WORLD_SCALE, (pr.radius + 30) * WORLD_SCALE, -0.9);
        }
      }
    }
    while (hIdx < TERRAIN_HOTSPOT_COUNT) {
      hotspots[hIdx++].set(0, 0, 0, 0);
    }

    // Update Subterranean Cavern floor & ceiling shaders (geothermal fissures + Echolocation Sonar wave)
    this.cavernFloorUniforms.uTime.value = this.time;
    this.cavernCeilingUniforms.uTime.value = this.time;
    const echoProg = this.echoPulseTimer > 0 ? 1 - this.echoPulseTimer / 2.0 : 0;
    const echoRadiusM = echoProg * 38.0;
    const echoStrength = this.echoPulseTimer > 0 ? Math.sin(echoProg * Math.PI) * 1.35 : 0;
    this.cavernFloorUniforms.uEchoOrigin.value.set(this.echoOriginMeters.x, this.echoOriginMeters.y, this.echoOriginMeters.z, echoRadiusM);
    this.cavernCeilingUniforms.uEchoOrigin.value.copy(this.cavernFloorUniforms.uEchoOrigin.value);
    this.cavernFloorUniforms.uEchoStrength.value = echoStrength;
    this.cavernCeilingUniforms.uEchoStrength.value = echoStrength;

    const cavHotspots = this.cavernFloorUniforms.uHotspots.value;
    let chIdx = 0;
    if (this.nest && this.nest.layer === 'cavern' && chIdx < TERRAIN_HOTSPOT_COUNT) {
      cavHotspots[chIdx++].set(
        this.nest.vent.x * WORLD_SCALE,
        this.nest.vent.y * WORLD_SCALE,
        (this.nest.vent.radius + 32) * WORLD_SCALE,
        1.15
      );
    }
    for (let i = this.scorchDecals.length - 1; i >= 0 && chIdx < TERRAIN_HOTSPOT_COUNT; i--) {
      const d = this.scorchDecals[i];
      if (d.layer !== 'cavern') continue;
      const lifeRatio = clamp(d.life / Math.max(0.1, d.maxLife), 0, 1);
      cavHotspots[chIdx++].set(
        d.x * WORLD_SCALE,
        d.y * WORLD_SCALE,
        d.radius * WORLD_SCALE * 1.55,
        (d.kind === 'acid' ? -1.1 : 1.1) * (0.35 + 0.65 * lifeRatio)
      );
    }
    for (let c = 0; c < this.activeCavernChunks.length && chIdx < TERRAIN_HOTSPOT_COUNT; c++) {
      const props = this.activeCavernChunks[c].props;
      for (let i = 0; i < props.length && chIdx < TERRAIN_HOTSPOT_COUNT; i++) {
        const pr = props[i];
        if (pr.kind === 'geothermal_vent') {
          cavHotspots[chIdx++].set(pr.x * WORLD_SCALE, pr.y * WORLD_SCALE, (pr.radius + 54) * WORLD_SCALE, 1.2);
        }
      }
    }
    while (chIdx < TERRAIN_HOTSPOT_COUNT) {
      cavHotspots[chIdx++].set(0, 0, 0, 0);
    }
    for (let k = 0; k < TERRAIN_HOTSPOT_COUNT; k++) {
      this.cavernCeilingUniforms.uHotspots.value[k].copy(cavHotspots[k]);
    }

    // Move directional sun shadow frustum and rim light with player
    this.sunLight.position.set(pxM + 18, pGroundM + 32, pzM + 14);
    this.sunLight.target.position.set(pxM, pGroundM, pzM);
    this.rimLight.position.set(pxM - 16, pGroundM + 14, pzM - 14);
    this.rimLight.target.position.set(pxM, pGroundM, pzM);

    const eggLayProgress =
      p.eggLayTimer > 0 ? clamp(1 - p.eggLayTimer / Math.max(0.01, p.eggLayDuration), 0, 1) : 0;
    const activeHeading = this.phase === 'title' ? p.angle : p.bodyAngle;

    // Compute heat-source proximity (Nest Thermal Vent, Geothermal Vents, Sky Updrafts, burning trees, thermal scorch puddles, caldera/abyss warmth, active breath)
    let heatGlowFactor = biome === 'caldera' || biome === 'thermal_abyss' ? 0.45 : p.inUpdraft ? 0.58 : 0;
    if (p.isBreathing) {
      heatGlowFactor = Math.max(heatGlowFactor, 0.65);
    }
    if (this.nest && (this.nest.layer ?? 'surface') === this.currentLayer) {
      const ventDist = Math.hypot(p.x - this.nest.vent.x, p.y - this.nest.vent.y);
      const ventMaxDist = this.nest.vent.radius + 145;
      if (ventDist < ventMaxDist) {
        heatGlowFactor = Math.max(heatGlowFactor, 1 - ventDist / ventMaxDist);
      }
    }
    for (let i = 0; i < this.scorchDecals.length; i++) {
      const d = this.scorchDecals[i];
      if (d.kind !== 'thermal' || (d.layer ?? 'surface') !== this.currentLayer) continue;
      const dist = Math.hypot(p.x - d.x, p.y - d.y);
      const maxD = d.radius + 115;
      if (dist < maxD) {
        heatGlowFactor = Math.max(heatGlowFactor, (1 - dist / maxD) * 0.9);
      }
    }
    for (let c = 0; c < this.getActiveLayerChunks().length; c++) {
      const props = this.getActiveLayerChunks()[c].props;
      for (let i = 0; i < props.length; i++) {
        const prop = props[i];
        if (prop.kind === 'geothermal_vent' || prop.kind === 'updraft_vent') {
          const dist = Math.hypot(p.x - prop.x, p.y - prop.y);
          const maxD = prop.radius + 150;
          if (dist < maxD) {
            heatGlowFactor = Math.max(heatGlowFactor, 1 - dist / maxD);
          }
        } else if (prop.kind === 'tree' && (prop.burningTimer ?? 0) > 0) {
          const dist = Math.hypot(p.x - prop.x, p.y - prop.y);
          const maxD = prop.radius + 130;
          if (dist < maxD) {
            heatGlowFactor = Math.max(heatGlowFactor, 1 - dist / maxD);
          }
        }
      }
    }

    const recentEggBoost = Math.max(
      eggLayProgress > 0 ? Math.sin(eggLayProgress * Math.PI) * 0.9 : 0,
      this.sacBirthFlashTimer > 0 ? (this.sacBirthFlashTimer / 0.55) * 0.95 : 0,
      clamp(this.recentEggLayTimer / 6.0, 0, 1)
    );
    const broodGlowBoost = clamp(Math.max(heatGlowFactor * 0.95, recentEggBoost), 0, 1.2);
    const activeTransferStage: 'idle' | 'transferring' | 'birthing' =
      p.eggLayTimer > 0
        ? p.sacTransferStage ?? 'idle'
        : this.sacBirthFlashTimer > 0
          ? 'birthing'
          : 'idle';
    const activeTransferProgress =
      p.eggLayTimer > 0
        ? p.sacTransferProgress ?? 0
        : this.sacBirthFlashTimer > 0
          ? 1 - this.sacBirthFlashTimer / 0.55
          : 0;
    const activeTransferMode =
      p.eggLayTimer > 0
        ? p.sacTransferMode ?? p.eggLayMode
        : this.sacBirthFlashTimer > 0
          ? this.sacBirthFlashMode
          : null;

    // Pulsating Xenogorgon Brood Sac point light illuminating dark caverns in both 1st- and 3rd-person camera modes
    const cavPulse = 0.78 + 0.22 * Math.sin(this.time * (2.6 + broodGlowBoost * 3.0));
    this.playerCavernLight.position.set(pxM, pGroundM + pElevM + 1.35, pzM);
    this.playerCavernLight.intensity = this.caveBlend * (4.2 + broodGlowBoost * 4.8) * cavPulse;
    this.playerCavernLight.distance = 22 + broodGlowBoost * 8;
    _tmpColor.set('#22d3ee').lerp(_bgColor.set('#fb923c'), clamp(heatGlowFactor * 0.75, 0, 0.85));
    this.playerCavernLight.color.copy(_tmpColor);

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
      sacTransferStage: activeTransferStage,
      sacTransferProgress: activeTransferProgress,
      sacTransferMode: activeTransferMode,
      broodGlowBoost,
      heatGlowFactor,
      isGliding: p.isGliding,
      wingFlap: this.wingFlapAnim,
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

    // The egg beat: the camera circles the clutch, no player rig on screen.
    if (this.lifeStage === 'egg') {
      this.ensureEggMesh();
      this.thirdPersonRig.root.visible = false;
      this.fpRig.root.visible = false;
      if (this.eggMesh) {
        this.eggMesh.root.position.set(pxM, pGroundM, pzM);
        this.eggMesh.root.visible = true;
        this.eggMesh.animate({
          time: this.time,
          age: this.eggAge,
          hatchProgress: clamp(1 - this.eggHatchTimer / EGG_HATCH_SECONDS, 0, 1),
          pulsePhase: this.time * 2,
        });
      }
      const orbitA = this.time * 0.45 + 0.7;
      const orbitR = 3.6;
      this.camera.position.set(
        pxM + Math.cos(orbitA) * orbitR,
        pGroundM + 1.75 + Math.sin(this.time * 0.8) * 0.12,
        pzM + Math.sin(orbitA) * orbitR
      );
      this.camera.lookAt(pxM, pGroundM + 0.55, pzM);
      return;
    }

    // Larval stages: their own low-slung body, third-person only, camera close to the ground.
    if (this.larvalRig) {
      this.thirdPersonRig.root.visible = false;
      this.fpRig.root.visible = false;
      const def = getLifeStageDef(this.lifeStage);
      const latching = this.latchTarget !== null;
      this.larvalRig.root.position.set(pxM, pGroundM + pElevM, pzM);
      this.larvalRig.root.rotation.y = -p.bodyAngle;
      this.larvalRig.animate({
        time: this.time,
        gaitPhase: p.gaitPhase,
        speedRatio,
        isLatching: latching,
        hitFlash: p.hitFlash,
      });

      const dist = 2.4 + (this.thirdPersonZoomCurrent - THIRD_PERSON_ZOOM_DEFAULT) * 0.45;
      const camX = pxM - Math.cos(p.angle) * dist + sx;
      const camZ = pzM - Math.sin(p.angle) * dist;
      const terrainUnderCam = this.getGroundHeightMeters(camX / WORLD_SCALE, camZ / WORLD_SCALE);
      const camY = Math.max(
        terrainUnderCam + 0.45,
        pGroundM + pElevM + def.eyeHeight + 0.75 + sy
      );
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(
        pxM + Math.cos(p.angle) * 0.5,
        pGroundM + pElevM + def.eyeHeight * 0.75,
        pzM + Math.sin(p.angle) * 0.5
      );
      return;
    }

    if (this.viewMode === 'first') {
      this.thirdPersonRig.root.visible = false;
      this.fpRig.root.visible = true;

      const crouchOffset = this.nest?.playerInside ? -0.35 : 0;
      const is15sDualSac =
        this.appearance.abdomen.birthingSacEnabled && p.eggLayDuration >= SAC_BIRTH_DURATION - 0.1;
      const eggBraceDip =
        eggLayProgress > 0 && (!is15sDualSac || eggLayProgress >= 0.78)
          ? -Math.sin(
              (is15sDualSac ? clamp((eggLayProgress - 0.78) / 0.22, 0, 1) : eggLayProgress) * Math.PI
            ) * 0.28
          : 0;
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
        sacTransferStage: activeTransferStage,
        isGliding: p.isGliding,
        wingFlap: this.wingFlapAnim,
      });
    } else {
      // Third-Person Predator View (zoomable in/out to inspect full body, extended torso/tail & Evolution morphs!)
      this.thirdPersonRig.root.visible = true;
      this.fpRig.root.visible = false;

      this.thirdPersonZoomCurrent = THREE.MathUtils.damp(
        this.thirdPersonZoomCurrent,
        this.thirdPersonZoomTarget,
        10,
        this.lastRenderDt
      );
      const matStats = computeMatriarchStats(this.evolution, this.appearance);
      const frame = computeThirdPersonCameraFrame({
        zoom: this.thirdPersonZoomCurrent,
        inNest: Boolean(this.nest?.playerInside),
        creatureScale: matStats.scaleMultiplier,
        torsoLength: this.appearance.torsoLength,
        abdomenLength: this.appearance.abdomen.abdomenLength,
        tailExtension: this.appearance.tail.dramaticExtension,
        pitch: p.pitch,
      });

      const camX = pxM - Math.cos(p.angle) * frame.dist + sx;
      const camZ = pzM - Math.sin(p.angle) * frame.dist;
      const terrainUnderCam = this.getGroundHeightMeters(camX / WORLD_SCALE, camZ / WORLD_SCALE);
      let finalCamY = Math.max(
        terrainUnderCam + 0.75,
        pGroundM + pElevM + frame.heightOffset - frame.pitchArc + sy
      );
      if (this.currentLayer === 'cavern') {
        const ceilM = getCavernCeilingHeightMeters(
          camX / WORLD_SCALE,
          camZ / WORLD_SCALE,
          this.seed,
          this.caveEntrances
        );
        finalCamY = Math.min(finalCamY, Math.max(terrainUnderCam + 0.75, ceilM - 0.85));
      }
      this.camera.position.set(camX, finalCamY, camZ);
      this.camera.lookAt(
        pxM + Math.cos(p.angle) * frame.lookForward,
        pGroundM + pElevM + 1.05,
        pzM + Math.sin(p.angle) * frame.lookForward
      );
    }
  }

  private render(): void {
    if (this.contextLost) return;
    this.sync3DSceneEntities();
    this.updateCameraAndRigs();
    this.renderer.render(this.scene, this.camera);

    if (this.minimapCanvas && this.minimapCtx && this.phase === 'playing') {
      const surfZ = this.getLayerGroundHeight2D(this.player.x, this.player.y, this.currentLayer);
      const altitudeMeters = Math.max(0, Math.round(((this.player.altZ2D ?? surfZ) - surfZ) * WORLD_SCALE));
      renderMinimap(
        this.minimapCtx,
        this.minimapCanvas.width,
        this.player,
        this.getActiveLayerChunks(),
        this.enemies,
        this.eggs,
        this.hatchlings,
        this.nest,
        this.currentLayer,
        this.caveEntrances,
        this.echoPulseTimer > 0,
        this.activeSkyChunks,
        altitudeMeters,
        this.player.skyZone ?? 'surface'
      );
    }
  }
}
